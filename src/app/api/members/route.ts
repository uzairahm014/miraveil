import { NextResponse } from "next/server";
import { memberCount } from "@/lib/members";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const count = await memberCount();
    return NextResponse.json(
      { count, available: true },
      { headers: { "cache-control": "no-store, max-age=0" } },
    );
  } catch (error) {
    console.error("Member count request could not reach the database", error);
    return NextResponse.json(
      { available: false, message: "Member count is unavailable until the database is connected." },
      { status: 503, headers: { "cache-control": "no-store, max-age=0" } },
    );
  }
}
