# RepairOps Architecture

## 1. System Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         Google Cloud Platform                           │
│                                                                         │
│  ┌──────────────┐    ┌─────────────────┐    ┌──────────────────────┐ │
│  │  Cloud Run   │───▶│   Cloud SQL     │    │  Secret Manager      │ │
│  │  (Next.js)   │    │  (PostgreSQL)   │    │  API keys, DB URL    │ │
│  └──────┬───────┘    └─────────────────┘    └──────────────────────┘ │
│         │                                                               │
│         ├──────────▶ Google Cloud Storage (attachments)                  │
│         ├──────────▶ Gemini API (AI triage, drafts)                     │
│         ├──────────▶ Twilio (SMS)                                       │
│         └──────────▶ SendGrid/Postmark (email)                          │
└─────────────────────────────────────────────────────────────────────────┘
         ▲                    ▲                    ▲
         │                    │                    │
    Coordinators          Tenants              Vendors/Owners
    (authenticated)    (public intake)      (secure token links)
```

## 2. Entity Relationships

```
Company ──┬── Users (roles)
          ├── Properties ── Units ── Tenants
          ├── Owners ── PropertyOwner ── Properties
          ├── Vendors
          ├── WorkOrders (central) ──┬── Messages
          │                          ├── Approvals
          │                          ├── Invoices
          │                          ├── Attachments
          │                          └── AuditLogs
          ├── GLAccounts ── JournalLines
          ├── BankAccounts
          ├── JournalEntries ── JournalLines   (double-entry)
          ├── Leases ──┬── LeaseTenants ── Tenants
          │            ├── RecurringCharges ── GLAccounts
          │            ├── LeasePayments ── JournalEntries
          │            └── JournalEntries      (lease A/R)
          └── CompanySettings
```

### Accounting model

Every financial event is a balanced `JournalEntry` with ≥2 `JournalLine`s
(`sum(debit) == sum(credit)`). Entries are tagged with optional
property/unit/lease dimensions for segment reporting. A lease's A/R balance is
derived from the Accounts Receivable lines tagged to that lease — the GL is the
single source of truth, and the tenant ledger is a projection of it. The ledger
is append-only: posted entries are reversed (mirror entry), never edited.

## 3. Service Boundaries

| Service | Responsibility |
|---------|---------------|
| `ai/` | Gemini client, prompts, triage, message drafting |
| `lib/auth/` | RBAC, secure tokens, company isolation |
| `lib/work-orders/` | State machine, transition validation |
| `lib/vendors/` | Recommendation scoring |
| `lib/approvals/` | Threshold resolution (company → property → owner) |
| `lib/messaging/` | Provider adapters (Twilio, email, console) |
| `lib/storage/` | GCS signed URLs, file validation |
| `lib/audit/` | Immutable audit trail |
| `lib/reporting/` | Aggregated metrics |
| `lib/accounting/` | Chart of accounts, double-entry ledger, trial balance |
| `lib/leases/` | Lease charges, payments, A/R ledger, proration & late fees |
| `lib/api/` | Shared HTTP error mapping |

## 4. API Route Map

| Method | Route | Auth | Purpose |
|--------|-------|------|---------|
| GET | `/api/health` | None | Liveness |
| GET | `/api/ready` | None | DB readiness |
| POST | `/api/intake/[slug]` | Public | Tenant request |
| GET | `/api/work-orders` | RBAC | List/filter WOs |
| GET/PATCH | `/api/work-orders/[id]` | RBAC | Detail/status change |
| GET/POST | `/api/work-orders/[id]/dispatch` | Dispatch perm | Recommend/dispatch |
| POST | `/api/work-orders/[id]/approval` | RBAC | Request owner approval |
| GET/POST | `/api/owner/approve/[token]` | Token | Owner decision |
| GET/POST | `/api/vendor/job/[token]` | Token | Vendor accept/decline |
| POST | `/api/messages/send` | RBAC | Send tenant update |
| POST/GET | `/api/attachments` | RBAC | Upload/read URLs |
| GET | `/api/reports` | RBAC | Metrics + CSV |
| GET/POST | `/api/accounting/accounts` | `accounting:view` / `accounting:manage` | Chart of accounts (optional balances) |
| GET/POST | `/api/accounting/journal` | `accounting:view` / `accounting:manage` | List / post journal entries |
| GET | `/api/accounting/trial-balance` | `accounting:view` | Trial balance (optional `asOf`) |
| GET/POST | `/api/leases` | `leases:view` / `leases:manage` | List / create leases |
| GET | `/api/leases/[id]` | `leases:view` | Lease detail + balance + ledger |
| POST | `/api/leases/[id]/charges` | `leases:manage` | Post a lease charge |
| GET/POST | `/api/leases/[id]/payments` | `leases:view` / `payments:record` | List / record payments |

## 5. Frontend Route Map

| Route | Audience | Purpose |
|-------|----------|---------|
| `/` | Public | Landing |
| `/request-maintenance/[slug]` | Tenant | Intake form |
| `/request-maintenance/[slug]/success` | Tenant | Confirmation |
| `/dashboard/work-orders` | Coordinator | WO table |
| `/dashboard/work-orders/[id]` | Coordinator | WO detail |
| `/dashboard/leases` | Manager | Lease list + rent |
| `/dashboard/financials` | Manager | GL balances + trial balance |
| `/dashboard/reports` | Manager | Reporting |
| `/vendor/job/[token]` | Vendor | Accept/decline |
| `/owner/approve/[token]` | Owner | Approve/reject |

## 6. Background Jobs (Future)

| Job | Trigger | Action |
|-----|---------|--------|
| Vendor SLA timeout | Cloud Scheduler / Tasks | Escalate if no vendor response in N hours |
| Approval expiry | Scheduled | Mark expired, notify coordinator |
| Inbound message processing | Webhook queue | Parse SMS/email replies |

## 7. External Integrations

- **Gemini API** — triage, owner approval drafts, tenant updates
- **Twilio** — outbound/inbound SMS
- **SendGrid/Postmark** — outbound/inbound email
- **GCS** — attachment storage with signed URLs
- **Secret Manager** — credential storage

## 8. Security Model

- Company-level data isolation on every query
- RBAC: 7 roles with permission matrix
- Public pages use expiring secure tokens (vendor job, owner approval)
- AI cannot dispatch, approve spending, or send external messages in MVP
- Audit log on every mutation
- Emergency detection is conservative → human escalation

## 9. Deployment Architecture

```
Cloud Build → Container Registry → Cloud Run
                                      │
                    ┌─────────────────┼─────────────────┐
                    ▼                 ▼                 ▼
              Cloud SQL          Secret Manager       GCS Bucket
              (PostgreSQL)       (credentials)        (attachments)
```

Container runs `prisma migrate deploy` on startup, then `node server.js` on `PORT` (8080).
