import { NextResponse } from "next/server";
import { requireOwner } from "@/lib/auth";
import { AdminError, updateEpisodeSources } from "@/lib/admin";
import { jsonError } from "@/lib/community";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const owner = await requireOwner();
    const { id } = await context.params;
    if (!/^ep_[a-zA-Z0-9]+$/.test(id)) {
      return NextResponse.json({ error: "Invalid episode id." }, { status: 400 });
    }
    const body = await request.json().catch(() => null);
    if (!body || !Array.isArray(body.sources)) {
      return NextResponse.json({ error: "Choose a source." }, { status: 400 });
    }
    const result = await updateEpisodeSources(owner.id, id, body.sources);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof AdminError) return NextResponse.json({ error: error.message }, { status: error.status });
    return jsonError(error);
  }
}
