"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DashboardNav } from "@/components/dashboard/DashboardNav";

export default function ReportsPage() {
  const [metrics, setMetrics] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/reports")
      .then((r) => r.json())
      .then(setMetrics)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="p-8">Loading reports...</div>;

  const m = metrics as {
    totalWorkOrders: number;
    openByStatus: Record<string, number>;
    byCategory: Record<string, number>;
    byUrgency: Record<string, number>;
    avgTimeToFirstResponseHours: number | null;
    avgTimeToVendorAssignmentHours: number | null;
    avgTimeToCompletionHours: number | null;
  } | null;

  return (
    <div className="min-h-screen">
      <header className="border-b bg-white">
        <div className="mx-auto max-w-7xl px-4 py-4 flex items-center justify-between">
          <h1 className="text-xl font-bold">Maintenance Reports</h1>
          <DashboardNav active="/dashboard/reports" />
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6 space-y-6">
        <div className="flex justify-end">
          <Button variant="outline" asChild>
            <a href="/api/reports?format=csv">Export CSV</a>
          </Button>
        </div>

        {!m || m.totalWorkOrders === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-muted-foreground">
              No data for the selected period. Seed the database to see sample reports.
            </CardContent>
          </Card>
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-4">
              <MetricCard title="Total Work Orders" value={String(m.totalWorkOrders)} />
              <MetricCard title="Avg First Response (hrs)" value={m.avgTimeToFirstResponseHours?.toFixed(1) ?? "N/A"} />
              <MetricCard title="Avg Vendor Assignment (hrs)" value={m.avgTimeToVendorAssignmentHours?.toFixed(1) ?? "N/A"} />
              <MetricCard title="Avg Completion (hrs)" value={m.avgTimeToCompletionHours?.toFixed(1) ?? "N/A"} />
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <BreakdownCard title="Open by Status" data={m.openByStatus} />
              <BreakdownCard title="By Category" data={m.byCategory} />
              <BreakdownCard title="By Urgency" data={m.byUrgency} />
            </div>
          </>
        )}
      </main>
    </div>
  );
}

function MetricCard({ title, value }: { title: string; value: string }) {
  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle></CardHeader>
      <CardContent><p className="text-2xl font-bold">{value}</p></CardContent>
    </Card>
  );
}

function BreakdownCard({ title, data }: { title: string; data: Record<string, number> }) {
  const entries = Object.entries(data ?? {});
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent>
        {entries.length === 0 ? (
          <p className="text-sm text-muted-foreground">No data</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {entries.map(([k, v]) => (
              <li key={k} className="flex justify-between">
                <span>{k.replace(/_/g, " ")}</span>
                <span className="font-medium">{v}</span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
