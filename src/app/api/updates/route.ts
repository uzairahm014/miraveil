import { NextResponse } from "next/server";
import { loadUpdates } from "@/lib/updates";

export const dynamic = "force-dynamic";

export async function GET() {
  const log = loadUpdates();
  return NextResponse.json(
    { ok: true, ...log, checkedAt: new Date().toISOString() },
    { headers: { "cache-control": "no-store" } },
  );
}
