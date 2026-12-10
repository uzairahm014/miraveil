import { NextResponse } from "next/server";
import { requireOwner } from "@/lib/auth";
import { createSeason, AdminError } from "@/lib/admin";
import { jsonError } from "@/lib/community";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const owner = await requireOwner();
    const { id } = await context.params;
    const seriesId = Number(id);
    if (!Number.isInteger(seriesId)) return NextResponse.json({ error: "Invalid series id." }, { status: 400 });
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid season." }, { status: 400 });
    const seasonId = await createSeason(owner.id, seriesId, body);
    return NextResponse.json({ ok: true, id: seasonId }, { status: 201 });
  } catch (error) {
    if (error instanceof AdminError) return NextResponse.json({ error: error.message }, { status: error.status });
    return jsonError(error);
  }
}
