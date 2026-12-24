import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const DEFAULT_STUN = ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"];

/**
 * ICE servers for the Watch Party voice call.
 *
 * Direct calls use public STUN. On strict office or symmetric-NAT networks a
 * TURN relay is needed. Set these server-only env vars to turn it on without
 * rebuilding the client:
 *   MIRAVEIL_TURN_URLS   comma-separated turn: or turns: URLs
 *   MIRAVEIL_TURN_USERNAME
 *   MIRAVEIL_TURN_CREDENTIAL
 * The credentials never reach the browser bundle; signed-in clients fetch them here.
 */
export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const servers: RTCIceServer[] = [{ urls: DEFAULT_STUN }];
  const turnUrls = (process.env.MIRAVEIL_TURN_URLS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean)
    .slice(0, 6);
  if (turnUrls.length > 0) {
    servers.push({
      urls: turnUrls,
      username: process.env.MIRAVEIL_TURN_USERNAME || undefined,
      credential: process.env.MIRAVEIL_TURN_CREDENTIAL || undefined,
    });
  }
  return NextResponse.json(
    { iceServers: servers, turn: turnUrls.length > 0 },
    { headers: { "cache-control": "no-store" } },
  );
}
