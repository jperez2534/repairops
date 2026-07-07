import { formatCurrency, formatDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AuditAction } from "@prisma/client";

interface AuditEntry {
  id: string;
  action: AuditAction;
  actorType: string;
  createdAt: Date | string;
  beforeState?: unknown;
  afterState?: unknown;
  metadata?: unknown;
  actorUser?: { name: string; role: string } | null;
}

export function AuditTimeline({ entries }: { entries: AuditEntry[] }) {
  if (entries.length === 0) {
    return <p className="text-sm text-muted-foreground">No audit entries yet.</p>;
  }

  return (
    <div className="space-y-3">
      {entries.map((entry) => (
        <div key={entry.id} className="flex gap-3 text-sm border-l-2 border-muted pl-4 py-1">
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <Badge variant="outline">{entry.action.replace(/_/g, " ")}</Badge>
              <span className="text-muted-foreground">
                {entry.actorUser?.name ?? entry.actorType}
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-1">{formatDate(entry.createdAt)}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

export function WorkOrderDetailCards({
  workOrder,
}: {
  workOrder: {
    id: string;
    title: string;
    status: string;
    urgency: string;
    category: string;
    emergencyFlag: boolean;
    habitabilityFlag: boolean;
    safetyConcern: boolean;
    aiSummary: string | null;
    aiConfidence: number | null;
    description: string;
    estimateAmount: unknown;
    finalCostAmount: unknown;
    accessNotes: string | null;
    petNotes: string | null;
    property: { addressLine1: string; city: string; state: string; zipCode: string };
    tenant: { name: string; email: string | null; phone: string | null } | null;
    assignedVendor: { companyName: string; contactPhone: string | null } | null;
    approvals: Array<{ status: string; amountRequested: unknown }>;
    auditLogs: AuditEntry[];
  };
}) {
  return (
    <div className="space-y-6">
      {workOrder.emergencyFlag && (
        <div className="rounded-md bg-red-50 border border-red-200 p-4 text-red-800 font-medium">
          Emergency — requires immediate coordinator attention
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-base">Classification</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex gap-2 flex-wrap">
              <Badge>{workOrder.status.replace(/_/g, " ")}</Badge>
              <Badge variant="secondary">{workOrder.urgency}</Badge>
              <Badge variant="outline">{workOrder.category}</Badge>
              {workOrder.aiConfidence != null && (
                <Badge variant="outline">AI {Math.round(workOrder.aiConfidence * 100)}%</Badge>
              )}
            </div>
            <p><strong>Summary:</strong> {workOrder.aiSummary ?? "—"}</p>
            {workOrder.habitabilityFlag && <p className="text-amber-700">Habitability concern flagged</p>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">Property & Tenant</CardTitle></CardHeader>
          <CardContent className="space-y-1 text-sm">
            <p>{workOrder.property.addressLine1}, {workOrder.property.city}, {workOrder.property.state} {workOrder.property.zipCode}</p>
            {workOrder.tenant && (
              <p>Tenant: {workOrder.tenant.name} {workOrder.tenant.phone && `• ${workOrder.tenant.phone}`}</p>
            )}
            {workOrder.accessNotes && <p>Access: {workOrder.accessNotes}</p>}
            {workOrder.petNotes && <p>Pets: {workOrder.petNotes}</p>}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">Vendor & Costs</CardTitle></CardHeader>
          <CardContent className="space-y-1 text-sm">
            <p>Vendor: {workOrder.assignedVendor?.companyName ?? "Not assigned"}</p>
            <p>Estimate: {formatCurrency(workOrder.estimateAmount as number)}</p>
            <p>Final: {formatCurrency(workOrder.finalCostAmount as number)}</p>
            {workOrder.approvals[0] && (
              <p>Owner approval: {workOrder.approvals[0].status}</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">Original Request</CardTitle></CardHeader>
          <CardContent className="text-sm whitespace-pre-wrap">{workOrder.description}</CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Audit Trail</CardTitle></CardHeader>
        <CardContent>
          <AuditTimeline entries={workOrder.auditLogs} />
        </CardContent>
      </Card>
    </div>
  );
}
