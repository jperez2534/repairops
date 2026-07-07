import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth/rbac";
import { toApiError } from "@/lib/api/errors";
import { LeaseStatus } from "@prisma/client";

const querySchema = z.object({
  page: z.coerce.number().min(1).default(1),
  pageSize: z.coerce.number().min(1).max(100).default(25),
  status: z.nativeEnum(LeaseStatus).optional(),
  propertyId: z.string().optional(),
  search: z.string().optional(),
});

const createSchema = z.object({
  propertyId: z.string().min(1),
  unitId: z.string().min(1),
  status: z.nativeEnum(LeaseStatus).default(LeaseStatus.DRAFT),
  startDate: z.string(),
  endDate: z.string().optional(),
  isMonthToMonth: z.boolean().default(false),
  rentAmount: z.number().positive(),
  depositAmount: z.number().nonnegative().default(0),
  rentDueDay: z.number().min(1).max(31).default(1),
  lateFeeAmount: z.number().nonnegative().default(0),
  lateFeeGraceDays: z.number().min(0).max(31).default(5),
  tenantIds: z.array(z.string()).min(1),
  notes: z.string().max(1000).optional(),
});

export async function GET(request: NextRequest) {
  try {
    const user = await requirePermission("leases:view");
    const query = querySchema.parse(
      Object.fromEntries(request.nextUrl.searchParams)
    );

    const where = {
      companyId: user.companyId,
      ...(query.status && { status: query.status }),
      ...(query.propertyId && { propertyId: query.propertyId }),
      ...(query.search
        ? {
            OR: [
              { property: { addressLine1: { contains: query.search, mode: "insensitive" as const } } },
              { tenants: { some: { tenant: { name: { contains: query.search, mode: "insensitive" as const } } } } },
            ],
          }
        : {}),
    };

    const [leases, total] = await Promise.all([
      prisma.lease.findMany({
        where,
        include: {
          property: { select: { id: true, addressLine1: true, city: true, state: true } },
          unit: { select: { id: true, unitNumber: true } },
          tenants: { include: { tenant: { select: { id: true, name: true, email: true } } } },
        },
        orderBy: [{ status: "asc" }, { startDate: "desc" }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      prisma.lease.count({ where }),
    ]);

    return NextResponse.json({
      data: leases,
      pagination: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.ceil(total / query.pageSize),
      },
    });
  } catch (error) {
    return toApiError(error, "Failed to fetch leases");
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requirePermission("leases:manage");
    const body = createSchema.parse(await request.json());

    const [property, unit, tenants] = await Promise.all([
      prisma.property.findFirst({ where: { id: body.propertyId, companyId: user.companyId } }),
      prisma.unit.findFirst({ where: { id: body.unitId, property: { companyId: user.companyId } } }),
      prisma.tenant.findMany({ where: { id: { in: body.tenantIds }, unit: { property: { companyId: user.companyId } } } }),
    ]);
    if (!property) return NextResponse.json({ error: "Property not found" }, { status: 404 });
    if (!unit) return NextResponse.json({ error: "Unit not found" }, { status: 404 });
    if (tenants.length !== body.tenantIds.length) {
      return NextResponse.json({ error: "One or more tenants not found" }, { status: 404 });
    }

    const lease = await prisma.lease.create({
      data: {
        companyId: user.companyId,
        propertyId: body.propertyId,
        unitId: body.unitId,
        status: body.status,
        startDate: new Date(body.startDate),
        endDate: body.endDate ? new Date(body.endDate) : undefined,
        isMonthToMonth: body.isMonthToMonth,
        rentAmount: body.rentAmount,
        depositAmount: body.depositAmount,
        rentDueDay: body.rentDueDay,
        lateFeeAmount: body.lateFeeAmount,
        lateFeeGraceDays: body.lateFeeGraceDays,
        notes: body.notes,
        tenants: {
          create: body.tenantIds.map((tenantId, i) => ({
            tenantId,
            isPrimary: i === 0,
          })),
        },
      },
      include: { tenants: { include: { tenant: true } } },
    });

    return NextResponse.json({ data: lease }, { status: 201 });
  } catch (error) {
    return toApiError(error, "Failed to create lease");
  }
}
