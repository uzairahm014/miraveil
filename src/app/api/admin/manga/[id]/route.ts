import { NextResponse } from "next/server";
import { requireOwner } from "@/lib/auth";
import { deleteAdminManga, AdminError } from "@/lib/admin";
import { jsonError } from "@/lib/community";

export const dynamic = "force-dynamic";

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const owner = await requireOwner();
    const { id } = await context.params;
    const mangaId = Number(id);
    if (!Number.isInteger(mangaId)) return NextResponse.json({ error: "Invalid manga id." }, { status: 400 });
    await deleteAdminManga(owner.id, mangaId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof AdminError) return NextResponse.json({ error: error.message }, { status: error.status });
    return jsonError(error);
  }
}
