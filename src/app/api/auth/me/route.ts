import { NextResponse } from "next/server";
import { getSessionUser, publicUser } from "@/lib/auth";
import { advanceLaunchPhase } from "@/lib/growth";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getSessionUser();
  return NextResponse.json(
    { user: user ? publicUser(user) : null, growth: await advanceLaunchPhase() },
    { headers: { "cache-control": "no-store" } },
  );
}
