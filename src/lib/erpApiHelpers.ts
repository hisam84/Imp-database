import { NextRequest, NextResponse } from "next/server";
import { logErpSync, verifyErpApiKey } from "@/lib/erpAuth";

export interface ListParams {
  page: number;
  limit: number;
  skip: number;
  updatedSince: Date | null;
  includeDeleted: boolean;
  search: string;
}

export function parseListParams(req: NextRequest): ListParams {
  const sp = req.nextUrl.searchParams;
  const pageRaw = parseInt(sp.get("page") || "1", 10);
  const limitRaw = parseInt(sp.get("limit") || "50", 10);

  const page = Number.isFinite(pageRaw) && pageRaw > 0 ? pageRaw : 1;
  const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(limitRaw, 500) : 50;
  const skip = (page - 1) * limit;

  const updatedSinceRaw = sp.get("updatedSince")?.trim();
  let updatedSince: Date | null = null;
  if (updatedSinceRaw) {
    const parsed = new Date(updatedSinceRaw);
    if (!Number.isNaN(parsed.getTime())) {
      updatedSince = parsed;
    }
  }

  const includeDeleted = sp.get("includeDeleted") === "true";
  const search = sp.get("search")?.trim() || "";

  return { page, limit, skip, updatedSince, includeDeleted, search };
}

export function buildPaginationMeta(total: number, page: number, limit: number) {
  return {
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit) || 1,
  };
}

export function parseOptionalDate(val: unknown): Date | null | undefined {
  if (val === undefined) return undefined;
  if (val === null || val === "") return null;
  const d = new Date(String(val));
  if (Number.isNaN(d.getTime())) {
    throw new Error(`Invalid date value: ${String(val)}`);
  }
  return d;
}

export async function withErpAuth(
  req: NextRequest,
  requiredScope: string,
  handler: (apiKeyId: string) => Promise<NextResponse>
): Promise<NextResponse> {
  const auth = await verifyErpApiKey(req, requiredScope);
  if (!auth.ok) {
    logErpSync({
      direction: "INBOUND",
      endpoint: req.nextUrl.pathname,
      method: req.method,
      statusCode: auth.response.status,
      summary: "Auth failed",
    }).catch(() => {});
    return auth.response;
  }

  try {
    const res = await handler(auth.apiKey.id);
    logErpSync({
      apiKeyId: auth.apiKey.id,
      direction: "INBOUND",
      endpoint: req.nextUrl.pathname + req.nextUrl.search,
      method: req.method,
      statusCode: res.status,
      summary: `OK (${auth.apiKey.name})`,
    }).catch(() => {});
    return res;
  } catch (err: any) {
    const message = err?.message || "Internal server error";
    const status = err?.code === "P2025" ? 404 : err?.code === "P2002" ? 409 : 500;
    logErpSync({
      apiKeyId: auth.apiKey.id,
      direction: "INBOUND",
      endpoint: req.nextUrl.pathname + req.nextUrl.search,
      method: req.method,
      statusCode: status,
      summary: message,
    }).catch(() => {});
    return NextResponse.json({ success: false, error: message }, { status });
  }
}
