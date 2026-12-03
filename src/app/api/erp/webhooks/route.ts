import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { maskWebhookSecret, validateWebhookUrl } from "@/lib/erpWebhook";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const webhooks = await prisma.erpWebhook.findMany({
      orderBy: { createdAt: "desc" },
    });
    const safeList = webhooks.map(({ secret, ...rest }) => ({
      ...rest,
      secretPreview: maskWebhookSecret(secret),
    }));
    return NextResponse.json({ success: true, data: safeList });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load webhooks" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const name = String(body?.name || "").trim();
    const url = String(body?.url || "").trim();

    if (!name || !url) {
      return NextResponse.json(
        { success: false, error: "Webhook name and URL are required" },
        { status: 400 }
      );
    }

    try {
      validateWebhookUrl(url);
    } catch (validationErr: any) {
      return NextResponse.json(
        { success: false, error: validationErr?.message || "Invalid webhook URL" },
        { status: 400 }
      );
    }

    const secret =
      String(body?.secret || "").trim() ||
      `whsec_${crypto.randomBytes(20).toString("hex")}`;

    const events =
      Array.isArray(body?.events) && body.events.length > 0 ? body.events : ["*"];

    const created = await prisma.erpWebhook.create({
      data: {
        name,
        url,
        secret,
        events,
        isActive: body?.isActive !== false,
      },
    });

    return NextResponse.json(
      {
        success: true,
        data: {
          ...created,
          secretPreview: maskWebhookSecret(created.secret),
        },
      },
      { status: 201 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to create webhook" },
      { status: 500 }
    );
  }
}
