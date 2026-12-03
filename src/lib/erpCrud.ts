import { NextRequest, NextResponse } from "next/server";
import {
  buildPaginationMeta,
  parseListParams,
  parseOptionalDate,
  withErpAuth,
} from "@/lib/erpApiHelpers";

export interface CrudResourceConfig {
  resource: string; // e.g. "institution"
  scope: string;    // e.g. "institutions"
  delegate: any;    // prisma.<model>
  hasSoftDelete?: boolean;
  hasUpdatedAt?: boolean;
  searchFields?: string[];
  dateFields?: string[];
  requiredOnCreate?: string[];
  defaultOrderBy?: Record<string, "asc" | "desc">;
  include?: Record<string, any>;
  allowedFields?: string[];
  sanitizeBody?: (body: Record<string, any>, isCreate: boolean) => Record<string, any>;
}

function buildDataPayload(
  body: Record<string, any>,
  config: CrudResourceConfig,
  isCreate: boolean
): Record<string, any> {
  const data: Record<string, any> = {};
  const allowed = config.allowedFields;

  for (const [key, value] of Object.entries(body)) {
    if (key === "id" || key === "createdAt" || key === "updatedAt") continue;
    if (allowed && !allowed.includes(key)) continue;

    if (config.dateFields?.includes(key)) {
      const parsed = parseOptionalDate(value);
      if (parsed !== undefined) data[key] = parsed;
    } else {
      data[key] = value;
    }
  }

  return config.sanitizeBody ? config.sanitizeBody(data, isCreate) : data;
}

export function createCollectionHandlers(config: CrudResourceConfig) {
  async function GET(req: NextRequest) {
    return withErpAuth(req, `read:${config.scope}`, async () => {
      const { page, limit, skip, updatedSince, includeDeleted, search } =
        parseListParams(req);

      const and: any[] = [];
      if (config.hasSoftDelete !== false && !includeDeleted) {
        and.push({ deletedAt: null });
      }
      if (updatedSince && config.hasUpdatedAt !== false) {
        and.push({ updatedAt: { gte: updatedSince } });
      }
      if (search && config.searchFields?.length) {
        and.push({
          OR: config.searchFields.map((field) => ({
            [field]: { contains: search },
          })),
        });
      }

      const where = and.length > 0 ? { AND: and } : {};

      const [data, total] = await Promise.all([
        config.delegate.findMany({
          where,
          skip,
          take: limit,
          orderBy: config.defaultOrderBy ?? { createdAt: "desc" },
          ...(config.include ? { include: config.include } : {}),
        }),
        config.delegate.count({ where }),
      ]);

      return NextResponse.json({
        success: true,
        data,
        meta: buildPaginationMeta(total, page, limit),
      });
    });
  }

  async function POST(req: NextRequest) {
    return withErpAuth(req, `write:${config.scope}`, async () => {
      const body = await req.json();
      if (!body || typeof body !== "object") {
        return NextResponse.json(
          { success: false, error: "Invalid JSON body" },
          { status: 400 }
        );
      }

      for (const field of config.requiredOnCreate ?? []) {
        if (
          body[field] === undefined ||
          body[field] === null ||
          String(body[field]).trim() === ""
        ) {
          return NextResponse.json(
            { success: false, error: `Missing required field: ${field}` },
            { status: 400 }
          );
        }
      }

      const data = buildDataPayload(body, config, true);
      const created = await config.delegate.create({
        data,
        ...(config.include ? { include: config.include } : {}),
      });

      return NextResponse.json({ success: true, data: created }, { status: 201 });
    });
  }

  return { GET, POST };
}

export function createItemHandlers(config: CrudResourceConfig) {
  async function GET(
    req: NextRequest,
    context: { params: { id: string } }
  ) {
    return withErpAuth(req, `read:${config.scope}`, async () => {
      const item = await config.delegate.findUnique({
        where: { id: context.params.id },
        ...(config.include ? { include: config.include } : {}),
      });
      if (!item) {
        return NextResponse.json(
          { success: false, error: `${config.resource} not found` },
          { status: 404 }
        );
      }
      return NextResponse.json({ success: true, data: item });
    });
  }

  async function PATCH(
    req: NextRequest,
    context: { params: { id: string } }
  ) {
    return withErpAuth(req, `write:${config.scope}`, async () => {
      const body = await req.json();
      if (!body || typeof body !== "object") {
        return NextResponse.json(
          { success: false, error: "Invalid JSON body" },
          { status: 400 }
        );
      }

      const data = buildDataPayload(body, config, false);
      const updated = await config.delegate.update({
        where: { id: context.params.id },
        data,
        ...(config.include ? { include: config.include } : {}),
      });

      return NextResponse.json({ success: true, data: updated });
    });
  }

  async function DELETE(
    req: NextRequest,
    context: { params: { id: string } }
  ) {
    return withErpAuth(req, `write:${config.scope}`, async () => {
      const hard = req.nextUrl.searchParams.get("hard") === "true";

      let result: any;
      if (config.hasSoftDelete !== false && !hard) {
        result = await config.delegate.update({
          where: { id: context.params.id },
          data: { deletedAt: new Date() },
        });
      } else {
        result = await config.delegate.delete({
          where: { id: context.params.id },
        });
      }

      return NextResponse.json({ success: true, data: result });
    });
  }

  return { GET, PATCH, DELETE };
}
