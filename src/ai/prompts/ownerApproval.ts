export function buildOwnerApprovalPrompt(input: {
  propertyAddress: string;
  issueSummary: string;
  vendorName: string;
  estimateAmount: number;
  pmNotes?: string;
}): string {
  return `Draft a professional owner approval request email for a maintenance repair.

Property: ${input.propertyAddress}
Issue: ${input.issueSummary}
Vendor: ${input.vendorName}
Estimated cost: $${input.estimateAmount.toFixed(2)}
PM notes: ${input.pmNotes ?? "None"}

Return JSON:
{
  "subject": "email subject line",
  "body": "email body in plain professional language",
  "amountSummary": "brief amount justification",
  "recommendation": "PM recommendation for approval"
}

Do not make legal guarantees. Do not authorize spending — only request approval.
Return only valid JSON.`;
}

export const OWNER_APPROVAL_REPAIR_PROMPT = `Fix this invalid JSON to match the owner approval draft schema:
{{INVALID_OUTPUT}}
Return only valid JSON.`;
