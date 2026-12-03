import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withErpAuth } from "@/lib/erpApiHelpers";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  return withErpAuth(req, "read:all", async () => {
    const sp = req.nextUrl.searchParams;
    const includeDeleted = sp.get("includeDeleted") === "true";
    const updatedSinceRaw = sp.get("updatedSince")?.trim();

    let updatedSince: Date | null = null;
    if (updatedSinceRaw) {
      const parsed = new Date(updatedSinceRaw);
      if (!Number.isNaN(parsed.getTime())) {
        updatedSince = parsed;
      }
    }

    const softDeleteFilter = includeDeleted ? {} : { deletedAt: null };
    const updatedFilter = updatedSince ? { updatedAt: { gte: updatedSince } } : {};
    const commonWhere = { ...softDeleteFilter, ...updatedFilter };

    const [
      institutions,
      customFields,
      companies,
      softwares,
      subscriptions,
      targetedClients,
      targetedCategories,
      employees,
      tasks,
    ] = await Promise.all([
      prisma.institution.findMany({
        where: commonWhere,
        orderBy: { instituteName: "asc" },
      }),
      prisma.customFieldDefinition.findMany({
        orderBy: { createdAt: "asc" },
      }),
      prisma.company.findMany({
        where: commonWhere,
        orderBy: { companyName: "asc" },
        include: { subscriptions: { include: { software: true } } },
      }),
      prisma.software.findMany({
        where: commonWhere,
        orderBy: { name: "asc" },
      }),
      prisma.companySubscription.findMany({
        where: commonWhere,
        orderBy: { createdAt: "desc" },
        include: { company: true, software: true },
      }),
      prisma.targetedClient.findMany({
        where: commonWhere,
        orderBy: { createdAt: "desc" },
      }),
      prisma.targetedCategory.findMany({
        where: updatedFilter,
        orderBy: { name: "asc" },
      }),
      prisma.employee.findMany({
        where: commonWhere,
        orderBy: { orderSerial: "asc" },
      }),
      prisma.task.findMany({
        where: commonWhere,
        orderBy: { dueDate: "asc" },
        include: { subtasks: true, assignees: true },
      }),
    ]);

    return NextResponse.json({
      success: true,
      exportedAt: new Date().toISOString(),
      filters: {
        includeDeleted,
        updatedSince: updatedSince ? updatedSince.toISOString() : null,
      },
      counts: {
        institutions: institutions.length,
        customFields: customFields.length,
        companies: companies.length,
        softwares: softwares.length,
        subscriptions: subscriptions.length,
        targetedClients: targetedClients.length,
        targetedCategories: targetedCategories.length,
        employees: employees.length,
        tasks: tasks.length,
      },
      data: {
        institutions,
        customFields,
        companies,
        softwares,
        subscriptions,
        targetedClients,
        targetedCategories,
        employees,
        tasks,
      },
    });
  }, { rateLimitMax: 15, rateLimitBucket: "export-all" });
}
