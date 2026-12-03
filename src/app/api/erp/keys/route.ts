import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { generateApiKey } from "@/lib/erpAuth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const keys = await prisma.erpApiKey.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        keyPrefix: true,
        scopes: true,
        isActive: true,
        lastUsedAt: true,
        expiresAt: true,
        createdAt: true,
      },
    });
    return NextResponse.json({ success: true, data: keys });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to load API keys" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const name = String(body?.name || "").trim();
    if (!name) {
      return NextResponse.json(
        { success: false, error: "Key name is required" },
        { status: 400 }
      );
    }

    const scopes = Array.isArray(body?.scopes) && body.scopes.length > 0
      ? body.scopes
      : ["*"];

    const expiresAt = body?.expiresAt ? new Date(body.expiresAt) : null;
    const { rawKey, keyPrefix, keyHash } = generateApiKey();

    const created = await prisma.erpApiKey.create({
      data: {
        name,
        keyPrefix,
        keyHash,
        scopes,
        expiresAt: expiresAt && !Number.isNaN(expiresAt.getTime()) ? expiresAt : null,
      },
      select: {
        id: true,
        name: true,
        keyPrefix: true,
        scopes: true,
        isActive: true,
        expiresAt: true,
        createdAt: true,
      },
    });

    return NextResponse.json(
      {
        success: true,
        data: { ...created, rawKey },
      },
      { status: 201 }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to create API key" },
      { status: 500 }
    );
  }
}
