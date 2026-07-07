"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const intakeFormSchema = z.object({
  tenantName: z.string().min(1, "Name is required"),
  tenantEmail: z.string().email("Valid email required").optional().or(z.literal("")),
  tenantPhone: z.string().optional(),
  addressLine1: z.string().min(1, "Address is required"),
  addressLine2: z.string().optional(),
  city: z.string().min(1, "City is required"),
  state: z.string().length(2, "Use 2-letter state code"),
  zipCode: z.string().min(5, "ZIP code required"),
  unitNumber: z.string().optional(),
  description: z.string().min(10, "Please describe the issue (min 10 characters)"),
  activelyDamaging: z.boolean(),
  accessNotes: z.string().optional(),
  petNotes: z.string().optional(),
  preferredTimes: z.string().optional(),
});

type IntakeFormData = z.infer<typeof intakeFormSchema>;

interface MaintenanceRequestFormProps {
  companySlug: string;
}

export function MaintenanceRequestForm({ companySlug }: MaintenanceRequestFormProps) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const form = useForm<IntakeFormData>({
    resolver: zodResolver(intakeFormSchema),
    defaultValues: {
      activelyDamaging: false,
      state: "TX",
    },
  });

  async function onSubmit(data: IntakeFormData) {
    setIsSubmitting(true);
    setError(null);

    try {
      const res = await fetch(`/api/intake/${companySlug}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      const result = await res.json();

      if (!res.ok) {
        throw new Error(result.error ?? "Submission failed");
      }

      const params = new URLSearchParams({
        id: result.workOrderId,
        emergency: result.emergencyFlag ? "1" : "0",
      });
      router.push(`/request-maintenance/${companySlug}/success?${params}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Your Information</CardTitle>
          <CardDescription>How we can reach you about this request</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="tenantName">Full Name</Label>
            <Input id="tenantName" {...form.register("tenantName")} />
            {form.formState.errors.tenantName && (
              <p className="text-sm text-destructive">{form.formState.errors.tenantName.message}</p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="tenantEmail">Email</Label>
            <Input id="tenantEmail" type="email" {...form.register("tenantEmail")} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="tenantPhone">Phone</Label>
            <Input id="tenantPhone" type="tel" {...form.register("tenantPhone")} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Property</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="addressLine1">Street Address</Label>
            <Input id="addressLine1" {...form.register("addressLine1")} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="unitNumber">Unit # (if applicable)</Label>
            <Input id="unitNumber" {...form.register("unitNumber")} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="city">City</Label>
            <Input id="city" {...form.register("city")} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="state">State</Label>
            <Input id="state" maxLength={2} {...form.register("state")} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="zipCode">ZIP Code</Label>
            <Input id="zipCode" {...form.register("zipCode")} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Issue Details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="description">Describe the problem</Label>
            <Textarea
              id="description"
              rows={5}
              placeholder="Please describe what's happening..."
              {...form.register("description")}
            />
            {form.formState.errors.description && (
              <p className="text-sm text-destructive">{form.formState.errors.description.message}</p>
            )}
          </div>

          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="activelyDamaging"
              {...form.register("activelyDamaging")}
              className="h-4 w-4"
            />
            <Label htmlFor="activelyDamaging">Issue is actively causing damage right now</Label>
          </div>

          <div className="space-y-2">
            <Label htmlFor="accessNotes">Access notes</Label>
            <Textarea id="accessNotes" rows={2} {...form.register("accessNotes")} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="petNotes">Pets on premises</Label>
            <Input id="petNotes" placeholder="e.g. Friendly dog in backyard" {...form.register("petNotes")} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="preferredTimes">Preferred times for visit</Label>
            <Input id="preferredTimes" placeholder="e.g. Weekdays after 5pm" {...form.register("preferredTimes")} />
          </div>
        </CardContent>
      </Card>

      {error && (
        <div className="rounded-md bg-destructive/10 p-4 text-sm text-destructive">{error}</div>
      )}

      <Button type="submit" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? "Submitting..." : "Submit Maintenance Request"}
      </Button>
    </form>
  );
}
