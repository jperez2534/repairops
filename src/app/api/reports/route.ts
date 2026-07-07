import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/rbac";
import { getReportMetrics, metricsToCsv } from "@/lib/reporting/reporting-service";
import { WorkOrderCategory } from "@prisma/client";

export async function GET(request: NextRequest) {
  try {
    const user = await requirePermission("reports:view");
    const params = request.nextUrl.searchParams;

    const filters = {
      companyId: user.companyId,
      startDate: params.get("startDate") ? new Date(params.get("startDate")!) : undefined,
      endDate: params.get("endDate") ? new Date(params.get("endDate")!) : undefined,
      propertyId: params.get("propertyId") ?? undefined,
      vendorId: params.get("vendorId") ?? undefined,
      category: params.get("category") as WorkOrderCategory | undefined,
    };

    const metrics = await getReportMetrics(filters);

    if (params.get("format") === "csv") {
      const csv = metricsToCsv(metrics);
      return new NextResponse(csv, {
        headers: {
          "Content-Type": "text/csv",
          "Content-Disposition": 'attachment; filename="repairops-report.csv"',
        },
      });
    }

    return NextResponse.json(metrics);
  } catch (error) {
    if (error instanceof Error && (error.name === "AuthError" || error.name === "ForbiddenError")) {
      return NextResponse.json({ error: error.message }, { status: error.name === "AuthError" ? 401 : 403 });
    }
    return NextResponse.json({ error: "Failed to generate report" }, { status: 500 });
  }
}
