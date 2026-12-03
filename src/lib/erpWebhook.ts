import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { logErpSync } from "@/lib/erpAuth";

export function signWebhookPayload(payload: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(payload).digest("hex");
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
    summary = `Network/Timeout error: ${err?.message || "Unknown error"}`;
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
