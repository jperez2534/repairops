"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { formatCurrency } from "@/lib/utils";

export default function OwnerApprovalPage() {
  const params = useParams();
  const token = params.token as string;
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);
  const [question, setQuestion] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/owner/approve/${token}`)
      .then((r) => r.json())
      .then(setData)
      .finally(() => setLoading(false));
  }, [token]);

  async function decide(decision: "APPROVED" | "REJECTED" | "QUESTION") {
    setSubmitting(true);
    const res = await fetch(`/api/owner/approve/${token}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision, question: decision === "QUESTION" ? question : undefined }),
    });
    const json = await res.json();
    setResult(res.ok ? `Decision recorded: ${decision}` : json.error);
    setSubmitting(false);
  }

  if (loading) return <div className="p-8 text-center">Loading...</div>;
  if (!data?.approval) return <div className="p-8 text-center text-destructive">Invalid or expired link</div>;

  const approval = data.approval as { amountRequested: number; pmRecommendation: string; aiDraftMessage: string; status: string };
  const workOrder = data.workOrder as { aiSummary: string; description: string };
  const property = data.property as { addressLine1: string; city: string; state: string };

  if (result) {
    return (
      <main className="min-h-screen flex items-center justify-center p-8">
        <Card className="max-w-md w-full">
          <CardContent className="pt-6 text-center">
            <p className="font-medium">{result}</p>
          </CardContent>
        </Card>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-muted/30 py-8">
      <div className="mx-auto max-w-lg px-4 space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Owner Approval Request</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <p><strong>Property:</strong> {property.addressLine1}, {property.city}, {property.state}</p>
            <p><strong>Issue:</strong> {workOrder.aiSummary ?? workOrder.description}</p>
            <p><strong>Amount:</strong> {formatCurrency(approval.amountRequested)}</p>
            {approval.pmRecommendation && <p><strong>PM Recommendation:</strong> {approval.pmRecommendation}</p>}
            <p className="text-muted-foreground">{approval.aiDraftMessage}</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6 space-y-4">
            <div className="flex gap-3">
              <Button className="flex-1" onClick={() => decide("APPROVED")} disabled={submitting}>
                Approve
              </Button>
              <Button variant="destructive" className="flex-1" onClick={() => decide("REJECTED")} disabled={submitting}>
                Reject
              </Button>
            </div>
            <Textarea
              placeholder="Ask a question..."
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
            />
            <Button variant="outline" className="w-full" onClick={() => decide("QUESTION")} disabled={submitting || !question}>
              Ask Question
            </Button>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
