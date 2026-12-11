import { NextResponse } from "next/server";
import { requireUser, Unauthorized } from "@/lib/auth";
import { jsonError } from "@/lib/community";
import { deleteStudioManga, StudioError, updateStudioManga } from "@/lib/manga-studio";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  try {
    const user = await requireUser();
    const id = Number((await context.params).id);
    if (!Number.isInteger(id)) return NextResponse.json({ error: "Invalid manga id." }, { status: 400 });
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return NextResponse.json({ error: "Invalid manga." }, { status: 400 });
    await updateStudioManga(user.id, id, body);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Unauthorized) return NextResponse.json({ error: error.message }, { status: 401 });
    if (error instanceof StudioError) return NextResponse.json({ error: error.message }, { status: error.status });
    return jsonError(error);
  }
}

export async function DELETE(_request: Request, context: Context) {
  try {
    const user = await requireUser();
    const id = Number((await context.params).id);
    if (!Number.isInteger(id)) return NextResponse.json({ error: "Invalid manga id." }, { status: 400 });
    await deleteStudioManga(user.id, id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Unauthorized) return NextResponse.json({ error: error.message }, { status: 401 });
    if (error instanceof StudioError) return NextResponse.json({ error: error.message }, { status: error.status });
    return jsonError(error);
  }
}
