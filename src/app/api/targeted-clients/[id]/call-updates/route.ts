import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { CallUpdate } from "@/lib/types";
import { extractNotesAndCalls, packNotesAndCalls } from "@/lib/callUpdatesStorage";

export const dynamic = "force-dynamic";
export const revalidate = 0;

// GET /api/targeted-clients/[id]/call-updates
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const client = await prisma.targetedClient.findUnique({
      where: { id: params.id },
      select: { id: true, notes: true },
    });

    if (!client) {
      return NextResponse.json({ error: "Targeted client not found" }, { status: 404 });
    }

    const { callUpdates: rawCalls } = extractNotesAndCalls(client.notes);
    const callUpdates: CallUpdate[] = rawCalls.map((c, idx) => ({
      ...c,
      id: c.id || `call_legacy_${idx}_${new Date(c.createdAt || Date.now()).getTime()}`,
    }));

    return NextResponse.json({ callUpdates });
  } catch (error: any) {
    console.error("GET /api/targeted-clients/[id]/call-updates error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to fetch call updates" },
      { status: 500 }
    );
  }
}

// POST /api/targeted-clients/[id]/call-updates
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const body = await req.json();
    const { employeeId, employeeName, subject, details } = body;

    if (!employeeName || !employeeName.trim()) {
      return NextResponse.json(
        { error: "Employee selection is required" },
        { status: 400 }
      );
    }

    if (!subject || !subject.trim()) {
      return NextResponse.json(
        { error: "Call subject is required" },
        { status: 400 }
      );
    }

    if (!details || !details.trim()) {
      return NextResponse.json(
        { error: "Call description/notes are required" },
        { status: 400 }
      );
    }

    const client = await prisma.targetedClient.findUnique({
      where: { id: params.id },
    });

    if (!client) {
      return NextResponse.json({ error: "Targeted client not found" }, { status: 404 });
    }

    const { userNotes, callUpdates: rawCalls } = extractNotesAndCalls(client.notes);
    const existingCalls: CallUpdate[] = rawCalls.map((c, idx) => ({
      ...c,
      id: c.id || `call_legacy_${idx}_${new Date(c.createdAt || Date.now()).getTime()}`,
    }));

    const newCallUpdate: CallUpdate = {
      id: `call_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      employeeId: employeeId || null,
      employeeName: employeeName.trim(),
      subject: subject.trim(),
      details: details.trim(),
      createdAt: new Date().toISOString(),
    };

    const updatedCalls = [newCallUpdate, ...existingCalls];
    const packed = packNotesAndCalls(userNotes, updatedCalls);

    const updated = await prisma.targetedClient.update({
      where: { id: params.id },
      data: {
        notes: packed,
      },
    });

    return NextResponse.json({
      success: true,
      callUpdate: newCallUpdate,
      callUpdates: updatedCalls,
      client: {
        ...updated,
        notes: userNotes || null,
        callUpdates: updatedCalls,
      },
    });
  } catch (error: any) {
    console.error("POST /api/targeted-clients/[id]/call-updates error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to save call update" },
      { status: 500 }
    );
  }
}

// PUT /api/targeted-clients/[id]/call-updates
export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const body = await req.json();
    const targetId = body.id || body.callId;
    const { employeeId, employeeName, subject, details } = body;

    if (!targetId) {
      return NextResponse.json(
        { error: "Call update ID is required" },
        { status: 400 }
      );
    }

    if (!employeeName || !employeeName.trim()) {
      return NextResponse.json(
        { error: "Employee selection is required" },
        { status: 400 }
      );
    }

    if (!subject || !subject.trim()) {
      return NextResponse.json(
        { error: "Call subject is required" },
        { status: 400 }
      );
    }

    if (!details || !details.trim()) {
      return NextResponse.json(
        { error: "Call description/notes are required" },
        { status: 400 }
      );
    }

    const client = await prisma.targetedClient.findUnique({
      where: { id: params.id },
    });

    if (!client) {
      return NextResponse.json({ error: "Targeted client not found" }, { status: 404 });
    }

    const { userNotes, callUpdates: rawCalls } = extractNotesAndCalls(client.notes);
    const existingCalls: CallUpdate[] = rawCalls.map((c, idx) => ({
      ...c,
      id: c.id || `call_legacy_${idx}_${new Date(c.createdAt || Date.now()).getTime()}`,
    }));

    const targetIdx = existingCalls.findIndex((c) => c.id === targetId);
    if (targetIdx === -1) {
      return NextResponse.json(
        { error: "Call update not found" },
        { status: 404 }
      );
    }

    const updatedCall: CallUpdate = {
      ...existingCalls[targetIdx],
      employeeId: employeeId || null,
      employeeName: employeeName.trim(),
      subject: subject.trim(),
      details: details.trim(),
      updatedAt: new Date().toISOString(),
    };

    existingCalls[targetIdx] = updatedCall;
    const packed = packNotesAndCalls(userNotes, existingCalls);

    const updated = await prisma.targetedClient.update({
      where: { id: params.id },
      data: {
        notes: packed,
      },
    });

    return NextResponse.json({
      success: true,
      callUpdate: updatedCall,
      callUpdates: existingCalls,
      client: {
        ...updated,
        notes: userNotes || null,
        callUpdates: existingCalls,
      },
    });
  } catch (error: any) {
    console.error("PUT /api/targeted-clients/[id]/call-updates error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to update call update" },
      { status: 500 }
    );
  }
}

// DELETE /api/targeted-clients/[id]/call-updates
export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    let targetId = req.nextUrl.searchParams.get("id") || req.nextUrl.searchParams.get("callId");
    if (!targetId) {
      try {
        const body = await req.json();
        targetId = body.id || body.callId;
      } catch {}
    }

    if (!targetId) {
      return NextResponse.json(
        { error: "Call update ID is required" },
        { status: 400 }
      );
    }

    const client = await prisma.targetedClient.findUnique({
      where: { id: params.id },
    });

    if (!client) {
      return NextResponse.json({ error: "Targeted client not found" }, { status: 404 });
    }

    const { userNotes, callUpdates: rawCalls } = extractNotesAndCalls(client.notes);
    const existingCalls: CallUpdate[] = rawCalls.map((c, idx) => ({
      ...c,
      id: c.id || `call_legacy_${idx}_${new Date(c.createdAt || Date.now()).getTime()}`,
    }));

    const updatedCalls = existingCalls.filter((c) => c.id !== targetId);
    const packed = packNotesAndCalls(userNotes, updatedCalls);

    const updated = await prisma.targetedClient.update({
      where: { id: params.id },
      data: {
        notes: packed,
      },
    });

    return NextResponse.json({
      success: true,
      callUpdates: updatedCalls,
      client: {
        ...updated,
        notes: userNotes || null,
        callUpdates: updatedCalls,
      },
    });
  } catch (error: any) {
    console.error("DELETE /api/targeted-clients/[id]/call-updates error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to delete call update" },
      { status: 500 }
    );
  }
}
