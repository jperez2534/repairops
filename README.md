# RepairOps

A property-management platform for independent residential managers (100–2,000 units), targeting feature parity with Buildium. RepairOps combines AI-assisted maintenance coordination with a real double-entry accounting engine and lease/rent management.

- **Maintenance & vendors** — tenant intake, AI triage, vendor recommendation & dispatch, owner approvals, invoice review, immutable audit trail.
- **Accounting** — company chart of accounts, double-entry general ledger, bank/trust accounts, trial balance, financial rollups.
- **Leasing** — leases, tenants, recurring rent charges, tenant payments, and per-lease A/R ledgers posted straight to the GL.

See the [Buildium Feature Parity Roadmap](#buildium-feature-parity-roadmap) for what's built and what's next.

## Tech Stack

- **Frontend/Backend:** Next.js 15 (App Router), TypeScript, Tailwind CSS, shadcn/ui
- **Database:** PostgreSQL via Prisma ORM
- **AI:** Google Gemini API (backend only)
- **Storage:** Google Cloud Storage
- **Messaging:** Twilio (SMS), SendGrid/Postmark (email)
- **Deployment:** Google Cloud Run, Cloud SQL, Secret Manager
- **Testing:** Vitest (unit), Playwright (e2e)

## Core Workflows

1. **Tenant intake** → web form at `/request-maintenance/[companySlug]`
2. **AI triage** → category, urgency, emergency detection, follow-up questions
3. **Coordinator review** → dashboard at `/dashboard/work-orders`
4. **Vendor recommendation & dispatch** → scored by trade, zip, preference
5. **Owner approval** → secure token link when estimate exceeds threshold
6. **Status updates** → tenant/vendor/owner messaging
7. **Close & audit** → invoice review, audit trail preserved

### Accounting & Leasing Workflows

8. **Chart of accounts** → default GL provisioned per company (`src/lib/accounting/chart-of-accounts.ts`)
9. **Lease setup** → property/unit, tenants, rent, deposit, recurring charges at `/dashboard/leases`
10. **Rent charges** → posted as double-entry journal entries (debit A/R, credit rental income)
11. **Payments** → debit bank/undeposited funds, credit A/R; per-lease running ledger
12. **Financials** → balances, net income, and trial balance at `/dashboard/financials`

Every ledger posting is validated to balance (debits == credits) in `src/lib/accounting/ledger.ts`; the ledger is append-only (entries are reversed, never edited).

## Project Structure

```
repairops/
├── prisma/
│   ├── schema.prisma      # Full multi-tenant schema
│   └── seed.ts            # Realistic demo data
├── src/
│   ├── ai/                # Gemini client, prompts, triage service
│   ├── app/               # Next.js pages & API routes
│   ├── components/        # UI components
│   └── lib/               # Auth, audit, state machine, vendors, etc.
│       ├── accounting/    # Chart of accounts + double-entry ledger
│       ├── leases/        # Lease charges, payments, A/R ledger
│       └── api/           # Shared API error mapping
├── e2e/                   # Playwright tests
├── Dockerfile
├── cloudbuild.yaml
└── deploy.sh
```

## Local Setup

```bash
# Clone and install
cd repairops
npm install

# Configure environment
cp .env.example .env
# Edit DATABASE_URL, GEMINI_API_KEY, etc.

# Database
npm run db:push        # or: npm run db:migrate
npm run db:seed

# Dev auth (uses seeded coordinator)
# Set AUTH_DEV_USER_ID from seed output in .env

# Start
npm run dev
```

Open http://localhost:3000

## Environment Variables

| Variable | Description |
|----------|-------------|
| `DATABASE_URL` | PostgreSQL connection string |
| `GEMINI_API_KEY` | Google AI Studio API key |
| `GCP_PROJECT_ID` | Google Cloud project |
| `GCS_BUCKET_NAME` | Attachments bucket |
| `APP_BASE_URL` | Public app URL |
| `AUTH_SECRET` | Session signing secret |
| `AUTH_DEV_USER_ID` | Dev-only: seeded user ID for auth |
| `TWILIO_*` | SMS credentials |
| `EMAIL_PROVIDER_API_KEY` | SendGrid/Postmark key |
| `ENABLE_REAL_MESSAGING` | `true` to send real SMS/email |
| `DEBUG_AI` | `true` to log AI responses |

## Database

```bash
npm run db:generate    # Generate Prisma client
npm run db:migrate     # Create migration (dev)
npm run db:migrate:deploy  # Apply migrations (prod)
npm run db:seed        # Seed demo data
npm run db:studio      # Prisma Studio GUI
```

## Tests

```bash
npm test               # Vitest unit tests
npm run test:e2e       # Playwright e2e
npm run typecheck      # TypeScript check
```

## AI Configuration

1. Get API key from [Google AI Studio](https://aistudio.google.com/)
2. Set `GEMINI_API_KEY` in `.env`
3. AI runs backend-only; prompts in `src/ai/prompts/`
4. Invalid AI output retries once, then falls back to `NEEDS_REVIEW`

## Messaging

- Development uses `ConsoleProvider` (logs to terminal)
- Set `ENABLE_REAL_MESSAGING=true` + Twilio/email credentials for production
- Inbound webhook placeholders at `PUT /api/messages/send`

## Google Cloud Storage

```bash
# Create bucket
gcloud storage buckets create gs://repairops-attachments --location=us-central1

# Local dev uses mock signed URLs
# Production: workload identity on Cloud Run (no key file needed)
```

## Google Cloud Run Deployment

### Prerequisites

- Cloud SQL PostgreSQL instance
- Secret Manager secrets
- GCS bucket for attachments
- Cloud Run API enabled

### Secret Manager Setup

```bash
PROJECT_ID=your-project

# Database URL (Cloud SQL Unix socket format for Cloud Run)
echo -n "postgresql://user:pass@/repairops?host=/cloudsql/PROJECT:REGION:INSTANCE" | \
  gcloud secrets create repairops-database-url --data-file=-

gcloud secrets create repairops-gemini-api-key --data-file=- <<< "your-gemini-key"
gcloud secrets create repairops-auth-secret --data-file=- <<< "$(openssl rand -base64 32)"
gcloud secrets create repairops-twilio-sid --data-file=- <<< "your-sid"
gcloud secrets create repairops-twilio-token --data-file=- <<< "your-token"
gcloud secrets create repairops-twilio-from --data-file=- <<< "+15551234567"
gcloud secrets create repairops-email-api-key --data-file=- <<< "your-email-key"
```

### Cloud SQL Connection

Cloud Run connects via Unix socket:
```
postgresql://USER:PASSWORD@/repairops?host=/cloudsql/PROJECT_ID:REGION:INSTANCE_NAME
```

Add `--add-cloudsql-instances PROJECT_ID:REGION:INSTANCE_NAME` to Cloud Run deploy.

### Deploy

```bash
# Via Cloud Build
gcloud builds submit --config cloudbuild.yaml

# Or manual
export GCP_PROJECT_ID=your-project
export CLOUD_SQL_CONNECTION=project:region:instance
export APP_BASE_URL=https://repairops-xxx.run.app
chmod +x deploy.sh && ./deploy.sh
```

### Health Checks

- Liveness: `GET /api/health`
- Readiness: `GET /api/ready` (verifies DB connectivity)

## Security Notes

- Multi-tenant isolation via `companyId` on all queries
- RBAC permission matrix in `src/lib/auth/rbac.ts`
- AI never dispatches vendors or approves spending in MVP
- Secure tokens for tenant/vendor/owner public pages (expiring, revocable)
- Attachments use signed URLs, not public buckets
- Gemini API key stored in Secret Manager, never exposed to frontend

## MVP Limitations

- Accounting & leasing cover the GL, leases, rent charges, and payments; online payment processing (ACH/card rails), tenant screening, and e-sign are not yet integrated
- Auth uses dev stub; wire Clerk/Firebase/Supabase for production
- GCS/Twilio/Email use placeholders until credentials configured
- PMS sync is a status placeholder only
- Vendor SLA timeout job is a placeholder
- Human-in-the-loop for all dispatch and owner approvals

## Roadmap

- [ ] Production auth (Clerk/Supabase)
- [ ] Real GCS, Twilio, SendGrid integration
- [ ] Vendor SLA timeout background job (Cloud Tasks)
- [ ] SMS/email inbound webhooks
- [ ] PMS integrations (AppFolio, Buildium)
- [ ] Mobile-optimized tenant intake
- [ ] Advanced scheduling & predictive maintenance

## Buildium Feature Parity Roadmap

Progress toward full Buildium parity. This is a large, multi-phase program; the
maintenance domain and the accounting/leasing foundation are in place.

**Done**
- [x] Multi-tenant core (companies, users, RBAC, audit trail)
- [x] Property / unit / tenant / owner portfolio
- [x] Maintenance work orders, vendor dispatch, owner approvals, invoices
- [x] Double-entry general ledger + chart of accounts + trial balance
- [x] Bank & trust accounts
- [x] Leases, lease tenants, recurring charges
- [x] Rent charges & tenant payments posted to the GL, per-lease A/R ledger
- [x] Financials dashboard (balances, net income, trial balance)

**Accounting (next)**
- [ ] Financial statements: balance sheet, income statement, cash flow
- [ ] Accounts payable: vendor bills, bill payments, checks, 1099s
- [ ] Bank reconciliation & bank feeds
- [ ] Owner statements & distributions (draws), management-fee automation
- [ ] Budgets vs. actuals

**Leasing & operations (next)**
- [ ] Recurring-charge auto-posting job + automatic late fees
- [ ] Online rent payments (ACH/card), autopay, tenant payment portal
- [ ] Rental listings, applications, tenant screening (credit/background/eviction)
- [ ] E-signature leases & document management
- [ ] Renters insurance & resident benefits

**Portals & platform (next)**
- [ ] Tenant, owner, and vendor self-service portals
- [ ] Announcements & bulk communications
- [ ] Association / HOA management (violations, ARC, board)
- [ ] Reporting suite & analytics dashboards
- [ ] Public REST API + Zapier/webhooks
