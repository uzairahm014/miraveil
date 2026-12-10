import { NextResponse } from "next/server";
import { requireOwner } from "@/lib/auth";
import { publishChapter, AdminError } from "@/lib/admin";
import { jsonError } from "@/lib/community";

export const dynamic = "force-dynamic";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const owner = await requireOwner();
    const { id } = await context.params;
    if (!/^mc_[a-zA-Z0-9]+$/.test(id)) return NextResponse.json({ error: "Invalid chapter id." }, { status: 400 });
    const result = await publishChapter(owner.id, id);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof AdminError) return NextResponse.json({ error: error.message }, { status: error.status });
    return jsonError(error);
  }
}
