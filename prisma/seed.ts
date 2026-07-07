import {
  PrismaClient,
  Prisma,
  Role,
  PropertyType,
  WorkOrderStatus,
  WorkOrderUrgency,
  WorkOrderCategory,
  VendorTrade,
  MessageChannel,
  MessageVisibility,
  ApprovalStatus,
  InvoiceStatus,
  AuditAction,
  ActorType,
  GLAccountType,
  GLAccountSubtype,
  BankAccountType,
  LeaseStatus,
  LeaseChargeCategory,
  RecurringFrequency,
  PaymentMethod,
  JournalEntryType,
} from "@prisma/client";

const prisma = new PrismaClient();

const ADDRESSES = [
  { line1: "1420 Oak Ridge Dr", city: "Austin", state: "TX", zip: "78745", type: PropertyType.SINGLE_FAMILY },
  { line1: "8834 Mesa Verde Ln", city: "Phoenix", state: "AZ", zip: "85032", type: PropertyType.SINGLE_FAMILY },
  { line1: "2201 Peachtree Ct", city: "Atlanta", state: "GA", zip: "30318", type: PropertyType.SINGLE_FAMILY },
  { line1: "456 Elmwood Ave", city: "Charlotte", state: "NC", zip: "28205", type: PropertyType.TOWNHOME },
  { line1: "789 Pine Valley Rd", city: "Dallas", state: "TX", zip: "75228", type: PropertyType.SINGLE_FAMILY },
  { line1: "321 Sunset Blvd", city: "Tampa", state: "FL", zip: "33612", type: PropertyType.SINGLE_FAMILY },
  { line1: "567 River Oaks Dr", city: "Houston", state: "TX", zip: "77019", type: PropertyType.SINGLE_FAMILY },
  { line1: "890 Magnolia St", city: "Nashville", state: "TN", zip: "37206", type: PropertyType.TOWNHOME },
  { line1: "234 Cedar Park Way", city: "Austin", state: "TX", zip: "78726", type: PropertyType.SINGLE_FAMILY },
  { line1: "678 Brookside Ln", city: "Raleigh", state: "NC", zip: "27609", type: PropertyType.SINGLE_FAMILY },
  { line1: "901 Lakewood Dr", city: "Denver", state: "CO", zip: "80219", type: PropertyType.SINGLE_FAMILY },
  { line1: "445 Maple Grove Apt", city: "Austin", state: "TX", zip: "78704", type: PropertyType.MULTIFAMILY },
  { line1: "1122 Riverside Complex", city: "San Antonio", state: "TX", zip: "78209", type: PropertyType.MULTIFAMILY },
  { line1: "333 Hill Country View", city: "Austin", state: "TX", zip: "78748", type: PropertyType.SINGLE_FAMILY },
  { line1: "556 Desert Bloom Ct", city: "Phoenix", state: "AZ", zip: "85018", type: PropertyType.SINGLE_FAMILY },
  { line1: "778 Coastal Breeze Dr", city: "Tampa", state: "FL", zip: "33629", type: PropertyType.SINGLE_FAMILY },
  { line1: "990 Mountain View Rd", city: "Denver", state: "CO", zip: "80210", type: PropertyType.SINGLE_FAMILY },
  { line1: "1234 Urban Lofts", city: "Atlanta", state: "GA", zip: "30308", type: PropertyType.MULTIFAMILY },
  { line1: "5678 Garden Terrace", city: "Charlotte", state: "NC", zip: "28203", type: PropertyType.TOWNHOME },
  { line1: "9012 Willow Creek Pass", city: "Dallas", state: "TX", zip: "75214", type: PropertyType.SINGLE_FAMILY },
];

const WORK_ORDER_TEMPLATES = [
  { title: "AC not cooling", desc: "The AC is not cooling. It is 92 degrees inside.", cat: WorkOrderCategory.HVAC, urg: WorkOrderUrgency.URGENT, emergency: false },
  { title: "Under-sink leak", desc: "Water leaking under kitchen sink, cabinet floor is wet.", cat: WorkOrderCategory.PLUMBING, urg: WorkOrderUrgency.URGENT, emergency: false },
  { title: "Outlet sparking", desc: "Bedroom outlet sparked when plugging in lamp, smells like burning.", cat: WorkOrderCategory.ELECTRICAL, urg: WorkOrderUrgency.EMERGENCY, emergency: true },
  { title: "Dishwasher broken", desc: "Dishwasher won't start, no error lights.", cat: WorkOrderCategory.APPLIANCE, urg: WorkOrderUrgency.ROUTINE, emergency: false },
  { title: "Pest issue", desc: "Seeing cockroaches in kitchen at night.", cat: WorkOrderCategory.PEST, urg: WorkOrderUrgency.ROUTINE, emergency: false },
  { title: "Roof leak", desc: "Water stain on ceiling after rain, dripping in closet.", cat: WorkOrderCategory.ROOF_GUTTER, urg: WorkOrderUrgency.URGENT, emergency: false },
  { title: "Broken lock", desc: "Front door lock is jammed, hard to get in.", cat: WorkOrderCategory.LOCK_KEY, urg: WorkOrderUrgency.URGENT, emergency: false },
  { title: "Paint peeling", desc: "Paint peeling on closet door, cosmetic only.", cat: WorkOrderCategory.GENERAL_HANDYMAN, urg: WorkOrderUrgency.COSMETIC, emergency: false },
];

const STATUSES: WorkOrderStatus[] = [
  WorkOrderStatus.NEW,
  WorkOrderStatus.NEEDS_REVIEW,
  WorkOrderStatus.READY_TO_DISPATCH,
  WorkOrderStatus.WAITING_VENDOR_ACCEPTANCE,
  WorkOrderStatus.VENDOR_ACCEPTED,
  WorkOrderStatus.IN_PROGRESS,
  WorkOrderStatus.WAITING_OWNER_APPROVAL,
  WorkOrderStatus.OWNER_APPROVED,
  WorkOrderStatus.COMPLETED_PENDING_REVIEW,
  WorkOrderStatus.INVOICE_REVIEW,
  WorkOrderStatus.CLOSED,
  WorkOrderStatus.ESCALATED,
];

async function main() {
  console.log("Seeding RepairOps...");

  await prisma.leasePayment.deleteMany();
  await prisma.journalLine.deleteMany();
  await prisma.journalEntry.deleteMany();
  await prisma.recurringCharge.deleteMany();
  await prisma.leaseTenant.deleteMany();
  await prisma.lease.deleteMany();
  await prisma.bankAccount.deleteMany();
  await prisma.gLAccount.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.message.deleteMany();
  await prisma.attachment.deleteMany();
  await prisma.invoice.deleteMany();
  await prisma.approval.deleteMany();
  await prisma.workOrder.deleteMany();
  await prisma.secureToken.deleteMany();
  await prisma.tenant.deleteMany();
  await prisma.unit.deleteMany();
  await prisma.propertyOwner.deleteMany();
  await prisma.property.deleteMany();
  await prisma.owner.deleteMany();
  await prisma.vendor.deleteMany();
  await prisma.user.deleteMany();
  await prisma.companySettings.deleteMany();
  await prisma.company.deleteMany();

  const company = await prisma.company.create({
    data: {
      name: "Sunbelt Property Management",
      slug: "sunbelt-pm",
      settings: {
        create: {
          defaultApprovalThreshold: 500,
          automationMode: "SUGGEST_ONLY",
          vendorAcceptanceSlaHours: 4,
          timezone: "America/Chicago",
        },
      },
    },
  });

  const users = await Promise.all([
    prisma.user.create({ data: { companyId: company.id, email: "admin@sunbeltpm.com", name: "Alex Admin", role: Role.ADMIN } }),
    prisma.user.create({ data: { companyId: company.id, email: "ops@sunbeltpm.com", name: "Olivia Ops", role: Role.OPERATIONS_MANAGER } }),
    prisma.user.create({ data: { companyId: company.id, email: "coord@sunbeltpm.com", name: "Chris Coordinator", role: Role.MAINTENANCE_COORDINATOR } }),
    prisma.user.create({ data: { companyId: company.id, email: "pm@sunbeltpm.com", name: "Pat Manager", role: Role.PROPERTY_MANAGER } }),
    prisma.user.create({ data: { companyId: company.id, email: "vendor@example.com", name: "Vendor User", role: Role.VENDOR } }),
  ]);

  const coordinator = users[2];

  const owners = await Promise.all(
    Array.from({ length: 12 }, (_, i) =>
      prisma.owner.create({
        data: {
          companyId: company.id,
          name: `Owner ${i + 1}`,
          email: `owner${i + 1}@example.com`,
          phone: `555-010${i}`,
          approvalThresholdOverride: i % 3 === 0 ? 750 : i % 3 === 1 ? 300 : null,
        },
      })
    )
  );

  const properties: Prisma.PropertyGetPayload<{ include: { units: true } }>[] = [];
  for (let i = 0; i < ADDRESSES.length; i++) {
    const addr = ADDRESSES[i];
    const prop = await prisma.property.create({
      data: {
        companyId: company.id,
        name: `Property ${i + 1}`,
        type: addr.type,
        addressLine1: addr.line1,
        city: addr.city,
        state: addr.state,
        zipCode: addr.zip,
        approvalThresholdOverride: i % 5 === 0 ? 400 : null,
        units: {
          create:
            addr.type === PropertyType.MULTIFAMILY
              ? [
                  { unitNumber: "A" },
                  { unitNumber: "B" },
                  { unitNumber: "C" },
                ]
              : [{ unitNumber: "1" }],
        },
      },
      include: { units: true },
    });

    await prisma.propertyOwner.create({
      data: {
        propertyId: prop.id,
        ownerId: owners[i % owners.length].id,
        ownershipPercent: 100,
      },
    });

    properties.push(prop);
  }

  const tenants = [];
  let tenantIdx = 0;
  for (const prop of properties) {
    for (const unit of prop.units.slice(0, prop.type === PropertyType.MULTIFAMILY ? 2 : 1)) {
      if (tenantIdx >= 25) break;
      const tenant = await prisma.tenant.create({
        data: {
          unitId: unit.id,
          name: `Tenant ${tenantIdx + 1}`,
          email: `tenant${tenantIdx + 1}@example.com`,
          phone: `555-02${String(tenantIdx).padStart(2, "0")}`,
        },
      });
      tenants.push({ tenant, property: prop, unit });
      tenantIdx++;
    }
  }

  const vendorData = [
    { name: "Austin Flow Plumbing", trades: [VendorTrade.PLUMBING], zips: ["78745", "78704", "78726", "78748"], emergency: true, rating: 4.8 },
    { name: "Desert Air Pros", trades: [VendorTrade.HVAC], zips: ["85032", "85018", "85001"], emergency: true, rating: 4.6 },
    { name: "SafeWire Electric", trades: [VendorTrade.ELECTRICAL], zips: ["78745", "75228", "30318", "28205"], emergency: true, rating: 4.9 },
    { name: "Appliance Fix Co", trades: [VendorTrade.APPLIANCE], zips: ["78745", "33612", "77019"], emergency: false, rating: 4.3 },
    { name: "PestAway Solutions", trades: [VendorTrade.PEST], zips: ["78745", "28205", "37206", "27609"], emergency: false, rating: 4.5 },
    { name: "HandyPro Services", trades: [VendorTrade.GENERAL_HANDYMAN], zips: ["78745", "78704", "75214", "28203"], emergency: false, rating: 4.2 },
    { name: "TopRoof Atlanta", trades: [VendorTrade.ROOF_GUTTER], zips: ["30318", "30308", "28205"], emergency: true, rating: 4.7 },
    { name: "LockFast Security", trades: [VendorTrade.LOCK_KEY], zips: ["78745", "75228", "33612"], emergency: true, rating: 4.4 },
    { name: "GreenScape Lawn", trades: [VendorTrade.LANDSCAPING], zips: ["78745", "78726", "85032"], emergency: false, rating: 4.1 },
    { name: "Sparkle Clean Crew", trades: [VendorTrade.CLEANING], zips: ["78745", "28205", "33629"], emergency: false, rating: 4.0 },
  ];

  const vendors = await Promise.all(
    vendorData.map((v, i) =>
      prisma.vendor.create({
        data: {
          companyId: company.id,
          companyName: v.name,
          contactName: `Contact ${i + 1}`,
          contactEmail: `vendor${i + 1}@example.com`,
          contactPhone: `555-03${String(i).padStart(2, "0")}`,
          trades: v.trades,
          serviceZipCodes: v.zips,
          emergencyAvailable: v.emergency,
          insuranceVerified: i % 2 === 0,
          licenseVerified: i % 3 !== 0,
          avgResponseTimeHours: 1 + (i % 5),
          rating: v.rating,
          preferredPropertyIds: i < 3 ? [properties[i].id] : [],
        },
      })
    )
  );

  const workOrders = [];
  for (let i = 0; i < 40; i++) {
    const template = WORK_ORDER_TEMPLATES[i % WORK_ORDER_TEMPLATES.length];
    const tenantCtx = tenants[i % tenants.length];
    const status = STATUSES[i % STATUSES.length];
    const vendor = vendors[i % vendors.length];

    const wo = await prisma.workOrder.create({
      data: {
        companyId: company.id,
        propertyId: tenantCtx.property.id,
        unitId: tenantCtx.unit.id,
        tenantId: tenantCtx.tenant.id,
        title: template.title,
        description: template.desc,
        status,
        urgency: template.urg,
        category: template.cat,
        trade: template.cat.toLowerCase(),
        aiSummary: template.desc.slice(0, 80),
        aiConfidence: 0.75 + (i % 20) / 100,
        emergencyFlag: template.emergency,
        habitabilityFlag: template.urg === WorkOrderUrgency.EMERGENCY || template.urg === WorkOrderUrgency.URGENT,
        assignedCoordinatorId: coordinator.id,
        assignedVendorId: ["WAITING_VENDOR_ACCEPTANCE", "VENDOR_ACCEPTED", "IN_PROGRESS", "CLOSED"].includes(status)
          ? vendor.id
          : null,
        estimateAmount: 150 + (i % 10) * 100,
        finalCostAmount: status === WorkOrderStatus.CLOSED ? 140 + (i % 10) * 95 : null,
        vendorDispatchedAt: ["WAITING_VENDOR_ACCEPTANCE", "VENDOR_ACCEPTED", "IN_PROGRESS"].includes(status)
          ? new Date(Date.now() - (i + 1) * 3600000)
          : null,
        completedAt: status === WorkOrderStatus.CLOSED ? new Date() : null,
        closedAt: status === WorkOrderStatus.CLOSED ? new Date() : null,
      },
    });
    workOrders.push(wo);
  }

  for (let i = 0; i < 10; i++) {
    const wo = workOrders[i + 5];
    const owner = owners[i % owners.length];
    await prisma.approval.create({
      data: {
        companyId: company.id,
        workOrderId: wo.id,
        ownerId: owner.id,
        status: [ApprovalStatus.PENDING, ApprovalStatus.APPROVED, ApprovalStatus.REJECTED][i % 3],
        amountRequested: 600 + i * 50,
        pmRecommendation: "Recommend approval — necessary repair",
        decidedAt: i % 3 !== 0 ? new Date() : null,
      },
    });
  }

  for (let i = 0; i < 8; i++) {
    const wo = workOrders[i + 30];
    await prisma.invoice.create({
      data: {
        companyId: company.id,
        workOrderId: wo.id,
        vendorId: vendors[i % vendors.length].id,
        status: [InvoiceStatus.PENDING_REVIEW, InvoiceStatus.APPROVED, InvoiceStatus.PAID][i % 3],
        amount: 450 + i * 75,
        estimateVariance: (i % 3) * 25 - 25,
      },
    });
  }

  for (let i = 0; i < 100; i++) {
    const wo = workOrders[i % workOrders.length];
    await prisma.message.create({
      data: {
        companyId: company.id,
        workOrderId: wo.id,
        channel: [MessageChannel.SMS, MessageChannel.EMAIL, MessageChannel.IN_APP, MessageChannel.SYSTEM][i % 4],
        visibility: [MessageVisibility.INTERNAL, MessageVisibility.TENANT_VISIBLE, MessageVisibility.VENDOR_VISIBLE][i % 3],
        direction: i % 5 === 0 ? "inbound" : "outbound",
        body: `Message ${i + 1} for work order ${wo.title}`,
        sendStatus: "sent",
        sentAt: new Date(Date.now() - i * 60000),
        senderUserId: i % 3 === 0 ? coordinator.id : null,
      },
    });
  }

  for (const wo of workOrders.slice(0, 10)) {
    await prisma.auditLog.create({
      data: {
        companyId: company.id,
        actorType: ActorType.SYSTEM,
        action: AuditAction.WORK_ORDER_CREATED,
        entityType: "WorkOrder",
        entityId: wo.id,
        workOrderId: wo.id,
        afterState: { status: "NEW" },
      },
    });
    await prisma.auditLog.create({
      data: {
        companyId: company.id,
        actorType: ActorType.AI,
        action: AuditAction.AI_TRIAGE_COMPLETED,
        entityType: "WorkOrder",
        entityId: wo.id,
        workOrderId: wo.id,
        metadata: { confidence: wo.aiConfidence },
      },
    });
  }

  // ─── Accounting: chart of accounts ─────────────────────────────────────────
  const chartDefs: {
    code: string;
    name: string;
    type: GLAccountType;
    subtype: GLAccountSubtype;
    systemKey: string;
  }[] = [
    { code: "1000", name: "Operating Bank Account", type: GLAccountType.ASSET, subtype: GLAccountSubtype.BANK, systemKey: "operating_cash" },
    { code: "1010", name: "Trust / Security Deposit Bank Account", type: GLAccountType.ASSET, subtype: GLAccountSubtype.BANK, systemKey: "trust_cash" },
    { code: "1050", name: "Undeposited Funds", type: GLAccountType.ASSET, subtype: GLAccountSubtype.CURRENT_ASSET, systemKey: "undeposited_funds" },
    { code: "1100", name: "Accounts Receivable", type: GLAccountType.ASSET, subtype: GLAccountSubtype.ACCOUNTS_RECEIVABLE, systemKey: "accounts_receivable" },
    { code: "1200", name: "Prepaid Rent (Asset offset)", type: GLAccountType.ASSET, subtype: GLAccountSubtype.CURRENT_ASSET, systemKey: "prepaid_rent" },
    { code: "2000", name: "Accounts Payable", type: GLAccountType.LIABILITY, subtype: GLAccountSubtype.ACCOUNTS_PAYABLE, systemKey: "accounts_payable" },
    { code: "2100", name: "Security Deposits Held", type: GLAccountType.LIABILITY, subtype: GLAccountSubtype.SECURITY_DEPOSIT_LIABILITY, systemKey: "security_deposits_held" },
    { code: "3000", name: "Owner Contributions", type: GLAccountType.EQUITY, subtype: GLAccountSubtype.EQUITY, systemKey: "owner_contribution" },
    { code: "3100", name: "Owner Distributions", type: GLAccountType.EQUITY, subtype: GLAccountSubtype.EQUITY, systemKey: "owner_distribution" },
    { code: "3900", name: "Retained Earnings", type: GLAccountType.EQUITY, subtype: GLAccountSubtype.EQUITY, systemKey: "retained_earnings" },
    { code: "4000", name: "Rental Income", type: GLAccountType.INCOME, subtype: GLAccountSubtype.OPERATING_INCOME, systemKey: "rental_income" },
    { code: "4100", name: "Late Fee Income", type: GLAccountType.INCOME, subtype: GLAccountSubtype.OPERATING_INCOME, systemKey: "late_fee_income" },
    { code: "4900", name: "Other Income", type: GLAccountType.INCOME, subtype: GLAccountSubtype.OPERATING_INCOME, systemKey: "other_income" },
    { code: "5000", name: "Repairs & Maintenance", type: GLAccountType.EXPENSE, subtype: GLAccountSubtype.OPERATING_EXPENSE, systemKey: "repairs_maintenance" },
    { code: "5100", name: "Management Fees", type: GLAccountType.EXPENSE, subtype: GLAccountSubtype.OPERATING_EXPENSE, systemKey: "management_fees" },
    { code: "5200", name: "Utilities", type: GLAccountType.EXPENSE, subtype: GLAccountSubtype.OPERATING_EXPENSE, systemKey: "utilities_expense" },
  ];

  const accountByKey: Record<string, string> = {};
  for (const def of chartDefs) {
    const acct = await prisma.gLAccount.create({
      data: {
        companyId: company.id,
        code: def.code,
        name: def.name,
        type: def.type,
        subtype: def.subtype,
        systemKey: def.systemKey,
        isDefault: true,
      },
    });
    accountByKey[def.systemKey] = acct.id;
  }

  const operatingBank = await prisma.bankAccount.create({
    data: {
      companyId: company.id,
      name: "Operating Checking",
      type: BankAccountType.CHECKING,
      glAccountId: accountByKey["operating_cash"],
      accountNumberMasked: "****4821",
    },
  });
  await prisma.bankAccount.create({
    data: {
      companyId: company.id,
      name: "Security Deposit Trust",
      type: BankAccountType.TRUST,
      isTrust: true,
      glAccountId: accountByKey["trust_cash"],
      accountNumberMasked: "****9930",
    },
  });

  // Helper: post a balanced two-line entry
  async function postEntry(params: {
    entryDate: Date;
    type: JournalEntryType;
    memo: string;
    leaseId?: string;
    propertyId?: string;
    unitId?: string;
    bankAccountId?: string;
    debitAccountId: string;
    creditAccountId: string;
    amount: number;
  }) {
    return prisma.journalEntry.create({
      data: {
        companyId: company.id,
        entryDate: params.entryDate,
        type: params.type,
        memo: params.memo,
        leaseId: params.leaseId,
        propertyId: params.propertyId,
        unitId: params.unitId,
        bankAccountId: params.bankAccountId,
        lines: {
          create: [
            { glAccountId: params.debitAccountId, debit: params.amount, credit: 0 },
            { glAccountId: params.creditAccountId, debit: 0, credit: params.amount },
          ],
        },
      },
    });
  }

  // ─── Leasing: leases, recurring rent, and posted ledger history ─────────────
  const now = new Date();
  const leaseTenants = tenants.slice(0, 18);
  let leaseCount = 0;
  let chargeCount = 0;
  let paymentCount = 0;

  for (let i = 0; i < leaseTenants.length; i++) {
    const ctx = leaseTenants[i];
    const rent = 1500 + (i % 8) * 210;
    const startDate = new Date(now.getFullYear(), now.getMonth() - 8, 1);

    const lease = await prisma.lease.create({
      data: {
        companyId: company.id,
        propertyId: ctx.property.id,
        unitId: ctx.unit.id,
        status: i % 9 === 0 ? LeaseStatus.MONTH_TO_MONTH : LeaseStatus.ACTIVE,
        startDate,
        endDate: i % 9 === 0 ? null : new Date(now.getFullYear() + 1, now.getMonth() - 8, 1),
        isMonthToMonth: i % 9 === 0,
        rentAmount: rent,
        depositAmount: rent,
        rentDueDay: 1,
        lateFeeAmount: 75,
        lateFeeGraceDays: 5,
        moveInDate: startDate,
        tenants: { create: { tenantId: ctx.tenant.id, isPrimary: true } },
      },
    });
    leaseCount++;

    await prisma.recurringCharge.create({
      data: {
        companyId: company.id,
        leaseId: lease.id,
        category: LeaseChargeCategory.RENT,
        glAccountId: accountByKey["rental_income"],
        amount: rent,
        frequency: RecurringFrequency.MONTHLY,
        dayOfMonth: 1,
        startDate,
        memo: "Monthly rent",
        nextRunDate: new Date(now.getFullYear(), now.getMonth() + 1, 1),
      },
    });

    // Post 6 months of rent charges + payments; leave the latest month unpaid
    // for every 3rd lease to create realistic outstanding A/R balances.
    for (let m = 6; m >= 1; m--) {
      const chargeDate = new Date(now.getFullYear(), now.getMonth() - m + 1, 1);
      await postEntry({
        entryDate: chargeDate,
        type: JournalEntryType.LEASE_CHARGE,
        memo: "Monthly rent",
        leaseId: lease.id,
        propertyId: ctx.property.id,
        unitId: ctx.unit.id,
        debitAccountId: accountByKey["accounts_receivable"],
        creditAccountId: accountByKey["rental_income"],
        amount: rent,
      });
      chargeCount++;

      const isLatestMonth = m === 1;
      const skipPayment = isLatestMonth && i % 3 === 0;
      if (!skipPayment) {
        const payDate = new Date(now.getFullYear(), now.getMonth() - m + 1, 3);
        const entry = await postEntry({
          entryDate: payDate,
          type: JournalEntryType.LEASE_PAYMENT,
          memo: "Rent payment",
          leaseId: lease.id,
          propertyId: ctx.property.id,
          unitId: ctx.unit.id,
          bankAccountId: operatingBank.id,
          debitAccountId: accountByKey["operating_cash"],
          creditAccountId: accountByKey["accounts_receivable"],
          amount: rent,
        });
        await prisma.leasePayment.create({
          data: {
            companyId: company.id,
            leaseId: lease.id,
            tenantId: ctx.tenant.id,
            amount: rent,
            method: PaymentMethod.ACH,
            receivedDate: payDate,
            bankAccountId: operatingBank.id,
            journalEntryId: entry.id,
          },
        });
        paymentCount++;
      }
    }

    // Security deposit collected at move-in (debit trust cash / credit deposits held)
    await postEntry({
      entryDate: startDate,
      type: JournalEntryType.BANK_DEPOSIT,
      memo: "Security deposit",
      leaseId: lease.id,
      propertyId: ctx.property.id,
      unitId: ctx.unit.id,
      debitAccountId: accountByKey["trust_cash"],
      creditAccountId: accountByKey["security_deposits_held"],
      amount: rent,
    });
  }

  console.log("Seed complete:");
  console.log(`  Company: ${company.slug}`);
  console.log(`  GL accounts: ${chartDefs.length}, Leases: ${leaseCount}`);
  console.log(`  Rent charges posted: ${chargeCount}, Payments: ${paymentCount}`);
  console.log(`  Users: ${users.length} (coordinator: ${coordinator.id})`);
  console.log(`  Properties: ${properties.length}, Tenants: ${tenants.length}`);
  console.log(`  Vendors: ${vendors.length}, Work Orders: ${workOrders.length}`);
  console.log(`\nSet AUTH_DEV_USER_ID=${coordinator.id} for dev auth`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
