import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requirePermission, assertCompanyAccess } from "@/lib/auth/rbac";
import { WorkOrderStatus, WorkOrderCategory, WorkOrderUrgency, Prisma } from "@prisma/client";

const querySchema = z.object({
  page: z.coerce.number().min(1).default(1),
  pageSize: z.coerce.number().min(1).max(100).default(20),
  status: z.nativeEnum(WorkOrderStatus).optional(),
  urgency: z.nativeEnum(WorkOrderUrgency).optional(),
  category: z.nativeEnum(WorkOrderCategory).optional(),
  propertyId: z.string().optional(),
  vendorId: z.string().optional(),
  coordinatorId: z.string().optional(),
  search: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
});

export async function GET(request: NextRequest) {
  try {
    const user = await requirePermission("work_orders:view");
    const params = Object.fromEntries(request.nextUrl.searchParams);
    const query = querySchema.parse(params);

    const where: Prisma.WorkOrderWhereInput = {
      companyId: user.companyId,
      ...(query.status && { status: query.status }),
      ...(query.urgency && { urgency: query.urgency }),
      ...(query.category && { category: query.category }),
      ...(query.propertyId && { propertyId: query.propertyId }),
      ...(query.vendorId && { assignedVendorId: query.vendorId }),
      ...(query.coordinatorId && { assignedCoordinatorId: query.coordinatorId }),
      ...(query.startDate || query.endDate
        ? {
            createdAt: {
              ...(query.startDate && { gte: new Date(query.startDate) }),
              ...(query.endDate && { lte: new Date(query.endDate) }),
            },
          }
        : {}),
      ...(query.search
        ? {
            OR: [
              { id: { contains: query.search, mode: "insensitive" } },
              { title: { contains: query.search, mode: "insensitive" } },
              { aiSummary: { contains: query.search, mode: "insensitive" } },
              { description: { contains: query.search, mode: "insensitive" } },
              { property: { addressLine1: { contains: query.search, mode: "insensitive" } } },
              { tenant: { name: { contains: query.search, mode: "insensitive" } } },
            ],
          }
        : {}),
    };

    const [workOrders, total] = await Promise.all([
      prisma.workOrder.findMany({
        where,
        include: {
          property: { select: { id: true, addressLine1: true, city: true, state: true, zipCode: true } },
          tenant: { select: { id: true, name: true, email: true, phone: true } },
          assignedVendor: { select: { id: true, companyName: true } },
          assignedCoordinator: { select: { id: true, name: true } },
        },
        orderBy: [{ emergencyFlag: "desc" }, { createdAt: "desc" }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      prisma.workOrder.count({ where }),
    ]);

    return NextResponse.json({
      data: workOrders,
      pagination: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.ceil(total / query.pageSize),
      },
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AuthError") {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    if (error instanceof Error && error.name === "ForbiddenError") {
      return NextResponse.json({ error: error.message }, { status: 403 });
    }
    console.error("Work orders list error:", error);
    return NextResponse.json({ error: "Failed to fetch work orders" }, { status: 500 });
  }
}
