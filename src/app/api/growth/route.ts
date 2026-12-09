import { NextResponse } from "next/server";
import { advanceLaunchPhase } from "@/lib/growth";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(advanceLaunchPhase(), {
    headers: { "cache-control": "no-store" },
  });
}
