import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 p-8">
      <div className="text-center space-y-2">
        <h1 className="text-4xl font-bold tracking-tight">RepairOps</h1>
        <p className="text-muted-foreground max-w-md">
          AI maintenance coordination for independent property managers.
        </p>
      </div>
      <div className="flex gap-4">
        <Button asChild>
          <Link href="/dashboard/work-orders">Coordinator Dashboard</Link>
        </Button>
        <Button variant="outline" asChild>
          <Link href="/request-maintenance/sunbelt-pm">Tenant Request (Demo)</Link>
        </Button>
      </div>
    </main>
  );
}
