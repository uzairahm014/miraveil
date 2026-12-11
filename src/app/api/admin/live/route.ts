import { NextResponse } from "next/server";
import { requireOwner } from "@/lib/auth";
import { activityTotals } from "@/lib/activity";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    await requireOwner();
    return NextResponse.json(await activityTotals(), { headers: { "cache-control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "Only the owner can see live activity." }, { status: 403 });
  }
}
