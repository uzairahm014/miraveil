import { NextResponse } from "next/server";
import { requireOwner } from "@/lib/auth";
import { createManga, deleteAdminManga, AdminError } from "@/lib/admin";
import { jsonError } from "@/lib/community";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const owner = await requireOwner();
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid manga." }, { status: 400 });
    const id = await createManga(owner.id, body);
    return NextResponse.json({ ok: true, id }, { status: 201 });
  } catch (error) {
    if (error instanceof AdminError) return NextResponse.json({ error: error.message }, { status: error.status });
    return jsonError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const owner = await requireOwner();
    const body = await request.json().catch(() => null);
    const id = Number(body?.id);
    if (!Number.isInteger(id)) return NextResponse.json({ error: "Invalid manga id." }, { status: 400 });
    await deleteAdminManga(owner.id, id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof AdminError) return NextResponse.json({ error: error.message }, { status: error.status });
    return jsonError(error);
  }
}
