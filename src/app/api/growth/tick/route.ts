import { NextResponse } from "next/server";
import { advanceLaunchPhase } from "@/lib/growth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    const header = request.headers.get("authorization");
    if (header !== `Bearer ${secret}`) {
      return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
    }
  }
  const growth = await advanceLaunchPhase();
  return NextResponse.json({ ok: true, ...growth });
}
