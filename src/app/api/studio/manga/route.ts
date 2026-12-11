import { NextResponse } from "next/server";
import { requireUser, Unauthorized } from "@/lib/auth";
import { jsonError } from "@/lib/community";
import { createStudioManga, listStudioManga, StudioError } from "@/lib/manga-studio";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireUser();
    return NextResponse.json({ manga: await listStudioManga(user.id) });
  } catch (error) {
    if (error instanceof Unauthorized) return NextResponse.json({ error: error.message }, { status: 401 });
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return NextResponse.json({ error: "Invalid manga." }, { status: 400 });
    const id = await createStudioManga(user.id, body);
    return NextResponse.json({ ok: true, id }, { status: 201 });
  } catch (error) {
    if (error instanceof Unauthorized) return NextResponse.json({ error: error.message }, { status: 401 });
    if (error instanceof StudioError) return NextResponse.json({ error: error.message }, { status: error.status });
    return jsonError(error);
  }
}
