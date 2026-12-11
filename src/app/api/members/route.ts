import { NextResponse } from "next/server";
import { memberCount } from "@/lib/members";

export const dynamic = "force-dynamic";

export async function GET() {
  const count = await memberCount();
  return NextResponse.json(
    { count },
    { headers: { "cache-control": "no-store, max-age=0" } },
  );
}
