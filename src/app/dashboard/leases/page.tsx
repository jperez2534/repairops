"use client";

import { useEffect, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DashboardNav } from "@/components/dashboard/DashboardNav";

interface LeaseRow {
  id: string;
  status: string;
  startDate: string;
  endDate: string | null;
  rentAmount: string;
  property: { addressLine1: string; city: string; state: string } | null;
  unit: { unitNumber: string | null } | null;
  tenants: { tenant: { id: string; name: string } }[];
}

const STATUS_VARIANT: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  ACTIVE: "default",
  DRAFT: "secondary",
  MONTH_TO_MONTH: "outline",
  EXPIRED: "secondary",
  TERMINATED: "destructive",
  RENEWED: "outline",
};

function currency(n: number): string {
  return n.toLocaleString("en-US", { style: "currency", currency: "USD" });
}

export default function LeasesPage() {
  const [leases, setLeases] = useState<LeaseRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/leases?pageSize=100")
      .then((r) => r.json())
      .then((res) => setLeases(res.data ?? []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-screen">
      <header className="border-b bg-white">
        <div className="mx-auto max-w-7xl px-4 py-4 flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold">Leases</h1>
            <p className="text-sm text-muted-foreground">
              Active leases, rent, and tenant ledgers
            </p>
          </div>
          <DashboardNav active="/dashboard/leases" />
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6">
        {loading ? (
          <div className="py-12 text-center text-muted-foreground">
            Loading leases...
          </div>
        ) : leases.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-muted-foreground">
              No leases yet. Seed the database or create a lease to get started.
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardContent className="p-0">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="px-4 py-3 font-medium">Property / Unit</th>
                    <th className="px-4 py-3 font-medium">Tenant(s)</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Term</th>
                    <th className="px-4 py-3 text-right font-medium">Rent</th>
                  </tr>
                </thead>
                <tbody>
                  {leases.map((lease) => (
                    <tr key={lease.id} className="border-b last:border-0 hover:bg-muted/40">
                      <td className="px-4 py-3">
                        <div className="font-medium">
                          {lease.property?.addressLine1 ?? "—"}
                          {lease.unit?.unitNumber ? ` · Unit ${lease.unit.unitNumber}` : ""}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {lease.property ? `${lease.property.city}, ${lease.property.state}` : ""}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {lease.tenants.map((t) => t.tenant.name).join(", ") || "—"}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={STATUS_VARIANT[lease.status] ?? "secondary"}>
                          {lease.status.replace(/_/g, " ")}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {new Date(lease.startDate).toLocaleDateString()}
                        {lease.endDate
                          ? ` – ${new Date(lease.endDate).toLocaleDateString()}`
                          : " – M2M"}
                      </td>
                      <td className="px-4 py-3 text-right font-medium">
                        {currency(Number(lease.rentAmount))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
}
