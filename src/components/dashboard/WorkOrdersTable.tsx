"use client";

import { useCallback, useEffect, useState } from "react";
import {
  useReactTable,
  getCoreRowModel,
  flexRender,
  createColumnHelper,
  type ColumnDef,
} from "@tanstack/react-table";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatDate } from "@/lib/utils";
import { WorkOrderStatus, WorkOrderUrgency, WorkOrderCategory } from "@prisma/client";

interface WorkOrderRow {
  id: string;
  title: string;
  status: WorkOrderStatus;
  urgency: WorkOrderUrgency;
  category: WorkOrderCategory;
  emergencyFlag: boolean;
  aiConfidence: number | null;
  aiSummary: string | null;
  createdAt: string;
  property: { addressLine1: string; city: string; state: string };
  tenant: { name: string } | null;
  assignedVendor: { companyName: string } | null;
}

const columnHelper = createColumnHelper<WorkOrderRow>();

const urgencyVariant = (urgency: WorkOrderUrgency, emergency: boolean) => {
  if (emergency) return "emergency" as const;
  if (urgency === "EMERGENCY" || urgency === "URGENT") return "warning" as const;
  return "secondary" as const;
};

const columns = [
  columnHelper.accessor("id", {
    header: "ID",
    cell: (info) => (
      <Link href={`/dashboard/work-orders/${info.getValue()}`} className="text-primary hover:underline font-mono text-xs">
        {String(info.getValue()).slice(0, 8)}
      </Link>
    ),
  }),
  columnHelper.accessor("aiSummary", {
    header: "Issue",
    cell: (info) => (
      <span className="max-w-[200px] truncate block">{info.getValue() ?? info.row.original.title}</span>
    ),
  }),
  columnHelper.accessor("property", {
    header: "Property",
    cell: (info) => {
      const p = info.getValue() as WorkOrderRow["property"];
      return `${p.addressLine1}, ${p.city}`;
    },
  }),
  columnHelper.accessor("tenant", {
    header: "Tenant",
    cell: (info) => (info.getValue() as WorkOrderRow["tenant"])?.name ?? "—",
  }),
  columnHelper.accessor("status", {
    header: "Status",
    cell: (info) => <Badge variant="outline">{String(info.getValue()).replace(/_/g, " ")}</Badge>,
  }),
  columnHelper.accessor("urgency", {
    header: "Urgency",
    cell: (info) => (
      <Badge variant={urgencyVariant(info.getValue() as WorkOrderUrgency, info.row.original.emergencyFlag)}>
        {String(info.getValue())}
      </Badge>
    ),
  }),
  columnHelper.accessor("category", {
    header: "Category",
    cell: (info) => <Badge variant="secondary">{String(info.getValue())}</Badge>,
  }),
  columnHelper.accessor("aiConfidence", {
    header: "AI",
    cell: (info) => {
      const v = info.getValue() as number | null;
      if (v == null) return "—";
      return `${Math.round(v * 100)}%`;
    },
  }),
  columnHelper.accessor("createdAt", {
    header: "Created",
    cell: (info) => formatDate(info.getValue() as string),
  }),
  columnHelper.display({
    id: "actions",
    header: "Actions",
    cell: (info) => (
      <Button variant="ghost" size="sm" asChild>
        <Link href={`/dashboard/work-orders/${info.row.original.id}`}>Review</Link>
      </Button>
    ),
  }),
] as ColumnDef<WorkOrderRow>[];

interface Filters {
  status?: string;
  urgency?: string;
  category?: string;
  search?: string;
}

export function WorkOrdersTable() {
  const [data, setData] = useState<WorkOrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState<Filters>({});
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });

  const fetchData = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ page: String(pagination.page), pageSize: "20" });
    if (filters.status) params.set("status", filters.status);
    if (filters.urgency) params.set("urgency", filters.urgency);
    if (filters.category) params.set("category", filters.category);
    if (filters.search) params.set("search", filters.search);

    try {
      const res = await fetch(`/api/work-orders?${params}`);
      if (res.ok) {
        const json = await res.json();
        setData(json.data);
        setPagination((p) => ({ ...p, ...json.pagination }));
      }
    } finally {
      setLoading(false);
    }
  }, [filters, pagination.page]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <Input
          placeholder="Search address, tenant, ID..."
          className="max-w-xs"
          value={filters.search ?? ""}
          onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
          onKeyDown={(e) => e.key === "Enter" && fetchData()}
        />
        <Select value={filters.status ?? "all"} onValueChange={(v) => setFilters((f) => ({ ...f, status: v === "all" ? undefined : v }))}>
          <SelectTrigger className="w-[180px]"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            {Object.values(WorkOrderStatus).map((s) => (
              <SelectItem key={s} value={s}>{s.replace(/_/g, " ")}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={filters.urgency ?? "all"} onValueChange={(v) => setFilters((f) => ({ ...f, urgency: v === "all" ? undefined : v }))}>
          <SelectTrigger className="w-[160px]"><SelectValue placeholder="Urgency" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Urgencies</SelectItem>
            {Object.values(WorkOrderUrgency).map((u) => (
              <SelectItem key={u} value={u}>{u}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button onClick={fetchData}>Apply Filters</Button>
      </div>

      {loading ? (
        <div className="py-12 text-center text-muted-foreground">Loading work orders...</div>
      ) : data.length === 0 ? (
        <div className="py-12 text-center text-muted-foreground">
          <p className="text-lg font-medium">No work orders found</p>
          <p className="text-sm mt-1">Try adjusting your filters or check back later.</p>
        </div>
      ) : (
        <div className="rounded-md border overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id} className="border-b bg-muted/50">
                  {hg.headers.map((h) => (
                    <th key={h.id} className="px-4 py-3 text-left font-medium">
                      {flexRender(h.column.columnDef.header, h.getContext())}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody>
              {table.getRowModel().rows.map((row) => (
                <tr
                  key={row.id}
                  className={`border-b hover:bg-muted/30 ${
                    row.original.emergencyFlag || row.original.status === "ESCALATED"
                      ? "bg-red-50"
                      : ""
                  }`}
                >
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="px-4 py-3">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pagination.totalPages > 1 && (
        <div className="flex justify-between items-center">
          <span className="text-sm text-muted-foreground">{pagination.total} total</span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={pagination.page <= 1} onClick={() => setPagination((p) => ({ ...p, page: p.page - 1 }))}>
              Previous
            </Button>
            <Button variant="outline" size="sm" disabled={pagination.page >= pagination.totalPages} onClick={() => setPagination((p) => ({ ...p, page: p.page + 1 }))}>
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
