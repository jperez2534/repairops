import { prisma } from "@/lib/db";
import { notFound } from "next/navigation";
import { MaintenanceRequestForm } from "@/components/intake/MaintenanceRequestForm";

export default async function TenantIntakePage({
  params,
}: {
  params: Promise<{ companySlug: string }>;
}) {
  const { companySlug } = await params;

  const company = await prisma.company.findUnique({
    where: { slug: companySlug },
  });

  if (!company) notFound();

  return (
    <main className="min-h-screen bg-muted/30 py-8">
      <div className="mx-auto max-w-2xl px-4">
        <div className="mb-8 text-center">
          <h1 className="text-2xl font-bold">Request Maintenance</h1>
          <p className="text-muted-foreground mt-1">{company.name}</p>
        </div>
        <MaintenanceRequestForm companySlug={companySlug} />
      </div>
    </main>
  );
}
