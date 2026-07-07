import { prisma } from "@/lib/db";
import { WorkOrderStatus, WorkOrderCategory, WorkOrderUrgency } from "@prisma/client";

export interface ReportFilters {
  companyId: string;
  startDate?: Date;
  endDate?: Date;
  propertyId?: string;
  vendorId?: string;
  category?: WorkOrderCategory;
}

export interface ReportMetrics {
  openByStatus: Record<string, number>;
  byCategory: Record<string, number>;
  byUrgency: Record<string, number>;
  avgTimeToFirstResponseHours: number | null;
  avgTimeToVendorAssignmentHours: number | null;
  avgTimeToCompletionHours: number | null;
  avgVendorResponseHours: number | null;
  avgOwnerApprovalHours: number | null;
  invoiceVarianceAvg: number | null;
  totalWorkOrders: number;
}

function hoursBetween(start: Date, end: Date): number {
  return (end.getTime() - start.getTime()) / (1000 * 60 * 60);
}

export async function getReportMetrics(filters: ReportFilters): Promise<ReportMetrics> {
  const where = {
    companyId: filters.companyId,
    ...(filters.propertyId && { propertyId: filters.propertyId }),
    ...(filters.vendorId && { assignedVendorId: filters.vendorId }),
    ...(filters.category && { category: filters.category }),
    ...(filters.startDate || filters.endDate
      ? {
          createdAt: {
            ...(filters.startDate && { gte: filters.startDate }),
            ...(filters.endDate && { lte: filters.endDate }),
          },
        }
      : {}),
  };

  const workOrders = await prisma.workOrder.findMany({
    where,
    include: {
      approvals: true,
      invoices: true,
      auditLogs: { where: { action: "TENANT_MESSAGE_SENT" }, orderBy: { createdAt: "asc" }, take: 1 },
    },
  });

  const openByStatus: Record<string, number> = {};
  const byCategory: Record<string, number> = {};
  const byUrgency: Record<string, number> = {};

  const firstResponseTimes: number[] = [];
  const vendorAssignmentTimes: number[] = [];
  const completionTimes: number[] = [];
  const vendorResponseTimes: number[] = [];
  const ownerApprovalTimes: number[] = [];
  const invoiceVariances: number[] = [];

  for (const wo of workOrders) {
    if (wo.status !== WorkOrderStatus.CLOSED && wo.status !== WorkOrderStatus.CANCELLED) {
      openByStatus[wo.status] = (openByStatus[wo.status] ?? 0) + 1;
    }
    byCategory[wo.category] = (byCategory[wo.category] ?? 0) + 1;
    byUrgency[wo.urgency] = (byUrgency[wo.urgency] ?? 0) + 1;

    if (wo.auditLogs[0]) {
      firstResponseTimes.push(hoursBetween(wo.createdAt, wo.auditLogs[0].createdAt));
    }

    if (wo.assignedVendorId && wo.vendorDispatchedAt) {
      vendorAssignmentTimes.push(hoursBetween(wo.createdAt, wo.vendorDispatchedAt));
    }

    if (wo.completedAt) {
      completionTimes.push(hoursBetween(wo.createdAt, wo.completedAt));
    }

    if (wo.vendorDispatchedAt && wo.vendorAcceptedAt) {
      vendorResponseTimes.push(hoursBetween(wo.vendorDispatchedAt, wo.vendorAcceptedAt));
    }

    for (const approval of wo.approvals) {
      if (approval.decidedAt) {
        ownerApprovalTimes.push(hoursBetween(approval.createdAt, approval.decidedAt));
      }
    }

    for (const invoice of wo.invoices) {
      if (invoice.estimateVariance != null) {
        invoiceVariances.push(Number(invoice.estimateVariance));
      }
    }
  }

  const avg = (arr: number[]) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null);

  return {
    openByStatus,
    byCategory,
    byUrgency,
    avgTimeToFirstResponseHours: avg(firstResponseTimes),
    avgTimeToVendorAssignmentHours: avg(vendorAssignmentTimes),
    avgTimeToCompletionHours: avg(completionTimes),
    avgVendorResponseHours: avg(vendorResponseTimes),
    avgOwnerApprovalHours: avg(ownerApprovalTimes),
    invoiceVarianceAvg: avg(invoiceVariances),
    totalWorkOrders: workOrders.length,
  };
}

export function metricsToCsv(metrics: ReportMetrics): string {
  const lines = [
    "Metric,Value",
    `Total Work Orders,${metrics.totalWorkOrders}`,
    `Avg Time to First Response (hrs),${metrics.avgTimeToFirstResponseHours?.toFixed(2) ?? "N/A"}`,
    `Avg Time to Vendor Assignment (hrs),${metrics.avgTimeToVendorAssignmentHours?.toFixed(2) ?? "N/A"}`,
    `Avg Time to Completion (hrs),${metrics.avgTimeToCompletionHours?.toFixed(2) ?? "N/A"}`,
    `Avg Vendor Response (hrs),${metrics.avgVendorResponseHours?.toFixed(2) ?? "N/A"}`,
    `Avg Owner Approval (hrs),${metrics.avgOwnerApprovalHours?.toFixed(2) ?? "N/A"}`,
    `Avg Invoice Variance,${metrics.invoiceVarianceAvg?.toFixed(2) ?? "N/A"}`,
    "",
    "Status,Count",
    ...Object.entries(metrics.openByStatus).map(([k, v]) => `${k},${v}`),
    "",
    "Category,Count",
    ...Object.entries(metrics.byCategory).map(([k, v]) => `${k},${v}`),
  ];
  return lines.join("\n");
}
