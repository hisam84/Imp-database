import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withErpAuth } from "@/lib/erpApiHelpers";

export async function GET(req: NextRequest) {
  return withErpAuth(req, "read:health", async () => {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({
      success: true,
      service: "Imp-database ERP API",
      version: "v1",
      timestamp: new Date().toISOString(),
      endpoints: [
        "/api/v1/health",
        "/api/v1/all",
        "/api/v1/institutions",
        "/api/v1/custom-fields",
        "/api/v1/companies",
        "/api/v1/softwares",
        "/api/v1/subscriptions",
        "/api/v1/targeted-clients",
        "/api/v1/targeted-categories",
        "/api/v1/employees",
        "/api/v1/tasks",
      ],
    });
  });
}
