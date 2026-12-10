import { NextResponse } from "next/server";
import { requireOwner } from "@/lib/auth";
import { createChapter, AdminError } from "@/lib/admin";
import { jsonError } from "@/lib/community";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const owner = await requireOwner();
    const { id } = await context.params;
    const mangaId = Number(id);
    if (!Number.isInteger(mangaId)) return NextResponse.json({ error: "Invalid manga id." }, { status: 400 });
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid chapter." }, { status: 400 });
    const chapterId = await createChapter(owner.id, mangaId, body);
    return NextResponse.json({ ok: true, id: chapterId }, { status: 201 });
  } catch (error) {
    if (error instanceof AdminError) return NextResponse.json({ error: error.message }, { status: error.status });
    return jsonError(error);
  }
}
