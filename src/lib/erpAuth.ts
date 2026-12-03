import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export function hashApiKey(rawKey: string): string {
  return crypto.createHash("sha256").update(rawKey).digest("hex");
}

export function generateApiKey(): {
  rawKey: string;
  keyPrefix: string;
  keyHash: string;
} {
  const randomPart = crypto.randomBytes(24).toString("hex");
  const rawKey = `imp_live_${randomPart}`;
  const keyPrefix = rawKey.slice(0, 16);
  const keyHash = hashApiKey(rawKey);
  return { rawKey, keyPrefix, keyHash };
}

function extractApiKey(req: NextRequest): string | null {
  const headerKey = req.headers.get("x-api-key")?.trim();
  if (headerKey) return headerKey;

  const authHeader = req.headers.get("authorization")?.trim();
  if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }

  const queryKey = req.nextUrl.searchParams.get("api_key")?.trim();
  if (queryKey) return queryKey;

  return null;
}

function hasRequiredScope(scopesValue: unknown, requiredScope?: string): boolean {
  if (!requiredScope) return true;
  if (!Array.isArray(scopesValue)) return false;

  const scopes = scopesValue.map((s) => String(s));
  if (scopes.includes("*") || scopes.includes(requiredScope)) return true;

  const [action] = requiredScope.split(":");
  if (action && scopes.includes(`${action}:*`)) return true;

  return false;
}

export async function logErpSync(entry: {
  apiKeyId?: string | null;
  webhookId?: string | null;
  direction: "INBOUND" | "OUTBOUND_WEBHOOK";
  event?: string | null;
  endpoint: string;
  method: string;
  statusCode: number;
  summary?: string | null;
}) {
  try {
    await prisma.erpSyncLog.create({
      data: {
        apiKeyId: entry.apiKeyId ?? null,
        webhookId: entry.webhookId ?? null,
        direction: entry.direction,
        event: entry.event ?? null,
        endpoint: entry.endpoint,
        method: entry.method,
        statusCode: entry.statusCode,
        summary: entry.summary ? entry.summary.slice(0, 1000) : null,
      },
    });
  } catch (err) {
    console.error("Failed to write ErpSyncLog:", err);
  }
}

export async function verifyErpApiKey(
  req: NextRequest,
  requiredScope?: string
): Promise<
  | { ok: true; apiKey: { id: string; name: string; scopes: unknown } }
  | { ok: false; response: NextResponse }
> {
  const rawKey = extractApiKey(req);
  if (!rawKey) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          success: false,
          error: "Missing API key. Provide x-api-key header or Authorization: Bearer <token>.",
        },
        { status: 401 }
      ),
    };
  }

  const keyHash = hashApiKey(rawKey);
  const apiKey = await prisma.erpApiKey.findUnique({
    where: { keyHash },
  });

  if (!apiKey || !apiKey.isActive) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, error: "Invalid or inactive API key." },
        { status: 401 }
      ),
    };
  }

  if (apiKey.expiresAt && apiKey.expiresAt < new Date()) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, error: "API key has expired." },
        { status: 401 }
      ),
    };
  }

  if (!hasRequiredScope(apiKey.scopes, requiredScope)) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          success: false,
          error: `Insufficient permissions. Required scope: ${requiredScope}`,
        },
        { status: 403 }
      ),
    };
  }

  // Update lastUsedAt without blocking the API response
  prisma.erpApiKey
    .update({
      where: { id: apiKey.id },
      data: { lastUsedAt: new Date() },
    })
    .catch(() => {});

  return {
    ok: true,
    apiKey: { id: apiKey.id, name: apiKey.name, scopes: apiKey.scopes },
  };
}
