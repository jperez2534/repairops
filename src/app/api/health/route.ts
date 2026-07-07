import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET() {
  return NextResponse.json({
    status: "ok",
    service: "repairops",
    timestamp: new Date().toISOString(),
  });
}
