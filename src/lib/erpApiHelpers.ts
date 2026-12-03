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

const rateLimitStore = new Map<string, number[]>();

export function checkRateLimit(
  bucketKey: string,
  maxRequests = 120,
  windowMs = 60_000
): boolean {
  const now = Date.now();
  const windowStart = now - windowMs;
  const timestamps = (rateLimitStore.get(bucketKey) || []).filter(
    (ts) => ts > windowStart
  );
  if (timestamps.length >= maxRequests) {
    rateLimitStore.set(bucketKey, timestamps);
    return false;
  }
  timestamps.push(now);
  rateLimitStore.set(bucketKey, timestamps);
  return true;
}

export function sanitizeEndpointForLog(
  pathname: string,
  searchParams: URLSearchParams
): string {
  const safeParams = new URLSearchParams(searchParams.toString());
  if (safeParams.has("api_key")) {
    safeParams.set("api_key", "***");
  }
  const qs = safeParams.toString();
  return qs ? `${pathname}?${qs}` : pathname;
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
  handler: (apiKeyId: string) => Promise<NextResponse>,
  options?: { rateLimitMax?: number; rateLimitBucket?: string }
): Promise<NextResponse> {
  const safeEndpoint = sanitizeEndpointForLog(
    req.nextUrl.pathname,
    req.nextUrl.searchParams
  );

  const auth = await verifyErpApiKey(req, requiredScope);
  if (!auth.ok) {
    logErpSync({
      direction: "INBOUND",
      endpoint: safeEndpoint,
      method: req.method,
      statusCode: auth.response.status,
      summary: "Auth failed",
    }).catch(() => {});
    return auth.response;
  }

  const limitMax = options?.rateLimitMax ?? 120;
  const bucket = `${auth.apiKey.id}:${options?.rateLimitBucket ?? "default"}`;
  if (!checkRateLimit(bucket, limitMax)) {
    logErpSync({
      apiKeyId: auth.apiKey.id,
      direction: "INBOUND",
      endpoint: safeEndpoint,
      method: req.method,
      statusCode: 429,
      summary: "Rate limit exceeded",
    }).catch(() => {});
    return NextResponse.json(
      { success: false, error: "Too many requests. Please slow down." },
      { status: 429 }
    );
  }

  try {
    const res = await handler(auth.apiKey.id);
    logErpSync({
      apiKeyId: auth.apiKey.id,
      direction: "INBOUND",
      endpoint: safeEndpoint,
      method: req.method,
      statusCode: res.status,
      summary: `OK (${auth.apiKey.name})`,
    }).catch(() => {});
    return res;
  } catch (err: any) {
    console.error(`ERP API error [${req.method} ${safeEndpoint}]:`, err);
    const status = err?.code === "P2025" ? 404 : err?.code === "P2002" ? 409 : 500;
    const publicMessage =
      status === 404
        ? "Record not found"
        : status === 409
          ? "Duplicate record conflict"
          : "Internal server error";

    logErpSync({
      apiKeyId: auth.apiKey.id,
      direction: "INBOUND",
      endpoint: safeEndpoint,
      method: req.method,
      statusCode: status,
      summary: err?.message || publicMessage,
    }).catch(() => {});
    return NextResponse.json(
      { success: false, error: publicMessage },
      { status }
    );
  }
}
