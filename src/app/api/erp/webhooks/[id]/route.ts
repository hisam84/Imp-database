import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { maskWebhookSecret, sendTestWebhook, validateWebhookUrl } from "@/lib/erpWebhook";

export async function POST(
  _req: NextRequest,
  context: { params: { id: string } }
) {
  try {
    const result = await sendTestWebhook(context.params.id);
    return NextResponse.json({ success: true, data: result });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to send test webhook" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: { id: string } }
) {
  try {
    const body = await req.json();
    if (typeof body.url === "string" && body.url.trim()) {
      try {
        validateWebhookUrl(body.url.trim());
      } catch (validationErr: any) {
        return NextResponse.json(
          { success: false, error: validationErr?.message || "Invalid webhook URL" },
          { status: 400 }
        );
      }
    }
    const updated = await prisma.erpWebhook.update({
      where: { id: context.params.id },
      data: {
        ...(typeof body.isActive === "boolean" ? { isActive: body.isActive } : {}),
        ...(typeof body.url === "string" && body.url.trim()
          ? { url: body.url.trim() }
          : {}),
        ...(Array.isArray(body.events) ? { events: body.events } : {}),
      },
    });
    const { secret, ...rest } = updated;
    return NextResponse.json({
      success: true,
      data: { ...rest, secretPreview: maskWebhookSecret(secret) },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to update webhook" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: { id: string } }
) {
  try {
    await prisma.erpWebhook.delete({ where: { id: context.params.id } });
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to delete webhook" },
      { status: 500 }
    );
  }
}
