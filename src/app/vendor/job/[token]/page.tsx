"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export default function VendorJobPage() {
  const params = useParams();
  const token = params.token as string;
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);
  const [proposedTime, setProposedTime] = useState("");
  const [note, setNote] = useState("");
  const [result, setResult] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/vendor/job/${token}`)
      .then((r) => r.json())
      .then(setData)
      .finally(() => setLoading(false));
  }, [token]);

  async function action(actionType: "accept" | "decline" | "propose_time") {
    const res = await fetch(`/api/vendor/job/${token}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: actionType, proposedTime, note }),
    });
    const json = await res.json();
    setResult(res.ok ? "Response recorded. Thank you!" : json.error);
  }

  if (loading) return <div className="p-8 text-center">Loading job...</div>;
  if (!data?.workOrder) return <div className="p-8 text-center text-destructive">Invalid or expired link</div>;

  const wo = data.workOrder as Record<string, unknown>;
  const property = data.property as { addressLine1: string; city: string; state: string; zipCode: string };

  if (result) {
    return (
      <main className="min-h-screen flex items-center justify-center p-8">
        <Card className="max-w-md w-full">
          <CardContent className="pt-6 text-center"><p>{result}</p></CardContent>
        </Card>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-muted/30 py-8">
      <div className="mx-auto max-w-lg px-4 space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Maintenance Job</CardTitle>
            <div className="flex gap-2">
              <Badge>{String(wo.urgency)}</Badge>
              <Badge variant="outline">{String(wo.category)}</Badge>
              {Boolean(wo.emergencyFlag) && <Badge variant="emergency">EMERGENCY</Badge>}
            </div>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p><strong>Address:</strong> {property.addressLine1}, {property.city}, {property.state} {property.zipCode}</p>
            <p><strong>Issue:</strong> {String(wo.aiSummary ?? wo.description)}</p>
            {wo.accessNotes ? <p><strong>Access:</strong> {String(wo.accessNotes)}</p> : null}
            {wo.petNotes ? <p><strong>Pets:</strong> {String(wo.petNotes)}</p> : null}
            {wo.preferredTimes ? <p><strong>Preferred times:</strong> {String(wo.preferredTimes)}</p> : null}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6 space-y-4">
            <Textarea placeholder="Notes (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
            <Input type="datetime-local" value={proposedTime} onChange={(e) => setProposedTime(e.target.value)} />
            <div className="flex gap-3">
              <Button className="flex-1" onClick={() => action("accept")}>Accept Job</Button>
              <Button variant="destructive" className="flex-1" onClick={() => action("decline")}>Decline</Button>
            </div>
            <Button variant="outline" className="w-full" onClick={() => action("propose_time")} disabled={!proposedTime}>
              Propose Time
            </Button>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
