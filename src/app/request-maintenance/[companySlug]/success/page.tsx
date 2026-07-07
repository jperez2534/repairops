import Link from "next/link";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default async function IntakeSuccessPage({
  params,
  searchParams,
}: {
  params: Promise<{ companySlug: string }>;
  searchParams: Promise<{ id?: string; emergency?: string }>;
}) {
  const { companySlug } = await params;
  const { id, emergency } = await searchParams;
  const isEmergency = emergency === "1";

  return (
    <main className="min-h-screen bg-muted/30 py-8">
      <div className="mx-auto max-w-lg px-4 space-y-6">
        <div className="text-center">
          <CheckCircle2 className="mx-auto h-12 w-12 text-green-600" />
          <h1 className="mt-4 text-2xl font-bold">Request Submitted</h1>
          <p className="text-muted-foreground mt-2">
            We&apos;ve received your maintenance request and our team is reviewing it.
          </p>
          {id && (
            <p className="text-sm text-muted-foreground mt-1">Reference: {id}</p>
          )}
        </div>

        {isEmergency && (
          <Card className="border-red-300 bg-red-50">
            <CardContent className="flex gap-3 pt-6">
              <AlertTriangle className="h-6 w-6 text-red-600 shrink-0" />
              <div>
                <p className="font-semibold text-red-800">We flagged this as urgent</p>
                <p className="text-sm text-red-700 mt-1">
                  If there is immediate danger, call emergency services (911). Our team has been alerted and will contact you shortly.
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        <div className="text-center">
          <Button variant="outline" asChild>
            <Link href={`/request-maintenance/${companySlug}`}>Submit Another Request</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
