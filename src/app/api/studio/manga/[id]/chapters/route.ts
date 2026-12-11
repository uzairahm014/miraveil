import { NextResponse } from "next/server";
import { requireUser, Unauthorized } from "@/lib/auth";
import { jsonError } from "@/lib/community";
import { createStudioChapter, StudioError } from "@/lib/manga-studio";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const mangaId = Number((await context.params).id);
    if (!Number.isInteger(mangaId)) return NextResponse.json({ error: "Invalid manga id." }, { status: 400 });
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const id = await createStudioChapter(user.id, mangaId, body ?? {});
    return NextResponse.json({ ok: true, id }, { status: 201 });
  } catch (error) {
    if (error instanceof Unauthorized) return NextResponse.json({ error: error.message }, { status: 401 });
    if (error instanceof StudioError) return NextResponse.json({ error: error.message }, { status: error.status });
    return jsonError(error);
  }
}
