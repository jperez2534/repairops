import { WorkOrdersTable } from "@/components/dashboard/WorkOrdersTable";
import { DashboardNav } from "@/components/dashboard/DashboardNav";

export default function WorkOrdersDashboardPage() {
  return (
    <div className="min-h-screen">
      <header className="border-b bg-white">
        <div className="mx-auto max-w-7xl px-4 py-4 flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold">Work Orders</h1>
            <p className="text-sm text-muted-foreground">Maintenance coordination dashboard</p>
          </div>
          <DashboardNav active="/dashboard/work-orders" />
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6">
        <WorkOrdersTable />
      </main>
    </div>
  );
}
