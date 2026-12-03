import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { logErpSync } from "@/lib/erpAuth";

export function signWebhookPayload(payload: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(payload).digest("hex");
}

export function maskWebhookSecret(secret: string): string {
  if (!secret || secret.length <= 10) return "****";
  return `${secret.slice(0, 6)}****${secret.slice(-4)}`;
}

function isIpv4Literal(host: string): boolean {
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(host);
}

function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (isIpv4Literal(normalized)) {
    const parts = normalized.split(".").map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n > 255)) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true; // 0.0.0.0/8, 10.0.0.0/8, 127.0.0.0/8
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local / cloud metadata)
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
    if (a >= 224) return true; // multicast/reserved
    return false;
  }
  if (normalized.includes(":")) {
    if (
      normalized === "::1" ||
      normalized === "::" ||
      normalized.startsWith("fc") ||
      normalized.startsWith("fd") ||
      normalized.startsWith("fe80") ||
      normalized.startsWith("::ffff:127.") ||
      normalized.startsWith("::ffff:10.") ||
      normalized.startsWith("::ffff:192.168.") ||
      normalized.startsWith("::ffff:169.254.")
    ) {
      return true;
    }
    return false;
  }
  return false;
}

export function validateWebhookUrl(urlStr: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(urlStr);
  } catch {
    throw new Error("Invalid webhook URL format");
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("Webhook URL must use https:// or http://");
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    throw new Error("Local or internal webhook hostnames are not allowed");
  }

  if ((isIpv4Literal(host) || host.includes(":")) && isPrivateOrReservedIp(host)) {
    throw new Error("Private or loopback IP addresses are not allowed for webhooks");
  }

  return parsed;
}

async function assertSafeWebhookTarget(urlStr: string) {
  const parsed = validateWebhookUrl(urlStr);
  const host = parsed.hostname.replace(/^\[|\]$/g, "");
  if (isIpv4Literal(host) || host.includes(":")) return;

  if (typeof window === "undefined") {
    const dns = await import(/* webpackIgnore: true */ "dns/promises");
    const records = await dns.lookup(host, { all: true });
    if (!records.length) {
      throw new Error("Could not resolve webhook hostname");
    }
    for (const rec of records) {
      if (isPrivateOrReservedIp(rec.address)) {
        throw new Error("Webhook hostname resolves to a blocked private/internal IP");
      }
    }
  }
}

function matchesWebhookEvent(configuredEvents: unknown, eventName: string): boolean {
  if (!Array.isArray(configuredEvents)) return false;
  const events = configuredEvents.map((e) => String(e));
  if (events.includes("*") || events.includes(eventName)) return true;
  const [resource] = eventName.split(".");
  if (resource && events.includes(`${resource}.*`)) return true;
  return false;
}

async function deliverWebhook(
  webhook: { id: string; url: string; secret: string },
  event: string,
  data: unknown
) {
  const timestamp = new Date().toISOString();
  const bodyObj = {
    event,
    timestamp,
    data,
  };
  const payload = JSON.stringify(bodyObj);
  const signature = signWebhookPayload(payload, webhook.secret);

  let statusCode = 0;
  let summary = "";

  try {
    await assertSafeWebhookTarget(webhook.url);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);

    const res = await fetch(webhook.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Webhook-Event": event,
        "X-Webhook-Timestamp": timestamp,
        "X-Webhook-Signature": `sha256=${signature}`,
      },
      body: payload,
      signal: controller.signal,
    });

    clearTimeout(timeout);
    statusCode = res.status;
    const text = await res.text().catch(() => "");
    summary = res.ok
      ? `Delivered (${statusCode})`
      : `Failed (${statusCode}): ${text.slice(0, 300)}`;
  } catch (err: any) {
    statusCode = 0;
    summary = `Blocked/Network error: ${err?.message || "Unknown error"}`;
  }

  await logErpSync({
    webhookId: webhook.id,
    direction: "OUTBOUND_WEBHOOK",
    event,
    endpoint: webhook.url,
    method: "POST",
    statusCode,
    summary,
  });

  return { statusCode, summary };
}

/**
 * Dispatches an outbound webhook event to all matching active ErpWebhook endpoints.
 * Non-blocking by default so API mutations stay fast.
 */
export function dispatchErpWebhook(event: string, data: unknown) {
  prisma.erpWebhook
    .findMany({ where: { isActive: true } })
    .then(async (webhooks) => {
      const matching = webhooks.filter((w) => matchesWebhookEvent(w.events, event));
      await Promise.allSettled(matching.map((w) => deliverWebhook(w, event, data)));
    })
    .catch((err) => {
      console.error("Failed to dispatch ERP webhooks:", err);
    });
}

export async function sendTestWebhook(webhookId: string) {
  const webhook = await prisma.erpWebhook.findUnique({ where: { id: webhookId } });
  if (!webhook) {
    throw new Error("Webhook not found");
  }
  return deliverWebhook(webhook, "webhook.test", {
    message: "Test webhook ping from Imp-database ERP integration",
    webhookId: webhook.id,
    webhookName: webhook.name,
  });
}
