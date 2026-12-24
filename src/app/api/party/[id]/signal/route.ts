import { NextResponse } from "next/server";
import { requireUser, Unauthorized } from "@/lib/auth";
import { rateLimit } from "@/lib/community";
import { run } from "@/lib/db";
import {
  getPartyRoom,
  isPartyMember,
  partyEnded,
  partyHeartbeat,
  prunePartySignals,
} from "@/lib/party";

export const dynamic = "force-dynamic";

const KINDS = ["offer", "answer", "candidate"] as const;

/** Relays one WebRTC voice signal to another member of the same room. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    if (!rateLimit(`party-signal:${user.id}`, 1800, 10 * 60 * 1000)) {
      return NextResponse.json({ error: "Voice signalling is too busy. Try again shortly." }, { status: 429 });
    }
    const { id } = await params;
    const room = await getPartyRoom(id);
    if (!room) return NextResponse.json({ error: "Watch party not found." }, { status: 404 });
    if (partyEnded(room)) return NextResponse.json({ error: "This watch party has ended." }, { status: 410 });

    const body = await request.json().catch(() => null);
    const toUserId = typeof body?.toUserId === "string" ? body.toUserId.slice(0, 80) : "";
    const kind = typeof body?.kind === "string" ? body.kind : "";
    const payload = typeof body?.payload === "string" ? body.payload : "";
    if (
      !toUserId ||
      toUserId === user.id ||
      !(KINDS as readonly string[]).includes(kind) ||
      !payload ||
      payload.length > 20_000
    ) {
      return NextResponse.json({ error: "Invalid voice signal." }, { status: 400 });
    }
    const [mine, theirs] = await Promise.all([
      isPartyMember(id, user.id),
      isPartyMember(id, toUserId),
    ]);
    if (!mine || !theirs) {
      return NextResponse.json({ error: "Both people must be in the room first." }, { status: 403 });
    }
    await run(
      `INSERT INTO party_signals (room_id, from_user, to_user, kind, payload, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      id,
      user.id,
      toUserId,
      kind,
      payload,
      new Date().toISOString(),
    );
    await partyHeartbeat(id, user.id);
    if (Math.random() < 0.05) void prunePartySignals(id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Unauthorized) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    return NextResponse.json({ error: "The voice signal could not be sent." }, { status: 500 });
  }
}
