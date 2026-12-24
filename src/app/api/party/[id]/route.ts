import { NextResponse } from "next/server";
import { requireUser, Unauthorized } from "@/lib/auth";
import { rateLimit } from "@/lib/community";
import { run } from "@/lib/db";
import {
  getPartyRoom,
  isPartyMember,
  joinParty,
  partyCursor,
  partyEnded,
  partyHeartbeat,
  partySignalsSince,
  partyState,
  prunePartySignals,
} from "@/lib/party";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Room state, member list and new WebRTC signals for the caller. Also a heartbeat. */
export async function GET(request: Request, { params }: Ctx) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const room = await getPartyRoom(id);
    if (!room) return NextResponse.json({ error: "Watch party not found." }, { status: 404 });
    if (partyEnded(room)) {
      return NextResponse.json({ error: "This watch party has ended." }, { status: 410 });
    }
    const url = new URL(request.url);
    const peek = url.searchParams.get("peek") === "1";
    if (!peek) {
      const joined = await joinParty(id, user.id);
      if (joined === "full") {
        return NextResponse.json(
          { error: "This watch party is full (12 people)." },
          { status: 409 },
        );
      }
    } else if (!(await isPartyMember(id, user.id))) {
      return NextResponse.json({ error: "Join this watch party first." }, { status: 403 });
    }
    const sinceRaw = Number(url.searchParams.get("since"));
    const since = Number.isFinite(sinceRaw) ? Math.max(0, Math.floor(sinceRaw)) : 0;
    const [signals, state, cursor] = await Promise.all([
      peek ? Promise.resolve([]) : partySignalsSince(id, user.id, since),
      partyState(room, user.id),
      partyCursor(id),
    ]);
    if (Math.random() < 0.05) void prunePartySignals(id);
    return NextResponse.json(
      {
        ...state,
        me: { userId: user.id, handle: user.handle, displayName: user.display_name, avatarUrl: user.avatar_url ?? null },
        signals,
        cursor,
      },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof Unauthorized) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    return NextResponse.json({ error: "The watch party could not be loaded." }, { status: 500 });
  }
}

/** Host-only controls: synced playback, episode switch or ending the room. */
export async function PATCH(request: Request, { params }: Ctx) {
  try {
    const user = await requireUser();
    if (!rateLimit(`party-sync:${user.id}`, 6000, 10 * 60 * 1000)) {
      return NextResponse.json({ error: "Watch party is syncing too often." }, { status: 429 });
    }
    const { id } = await params;
    const room = await getPartyRoom(id);
    if (!room) return NextResponse.json({ error: "Watch party not found." }, { status: 404 });
    if (room.host_user_id !== user.id) {
      return NextResponse.json({ error: "Only the host controls playback." }, { status: 403 });
    }
    if (partyEnded(room)) return NextResponse.json({ error: "This watch party has ended." }, { status: 410 });
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }
    const now = new Date().toISOString();

    if (body.active === false) {
      await run(
        "UPDATE party_rooms SET is_active = 0, is_playing = 0, updated_at = ? WHERE id = ? AND host_user_id = ?",
        now,
        id,
        user.id,
      );
      return NextResponse.json({ ok: true, active: false });
    }

    if (body.episode !== undefined) {
      const episode = Number(body.episode);
      if (!Number.isInteger(episode) || episode < 1 || episode > 5000) {
        return NextResponse.json({ error: "Choose an episode number between 1 and 5000." }, { status: 400 });
      }
      await run(
        'UPDATE party_rooms SET episode = ?, "current_time" = 0, is_playing = 0, updated_at = ? WHERE id = ? AND host_user_id = ?',
        episode,
        now,
        id,
        user.id,
      );
      await partyHeartbeat(id, user.id);
      return NextResponse.json({ ok: true, episode });
    }

    const position = Number(body.position);
    if (!Number.isFinite(position) || position < 0 || position > 24 * 60 * 60 || typeof body.playing !== "boolean") {
      return NextResponse.json({ error: "Send a valid playback position and play state." }, { status: 400 });
    }
    await run(
      'UPDATE party_rooms SET "current_time" = ?, is_playing = ?, updated_at = ? WHERE id = ? AND host_user_id = ? AND is_active = 1',
      position,
      body.playing ? 1 : 0,
      now,
      id,
      user.id,
    );
    await partyHeartbeat(id, user.id);
    return NextResponse.json({ ok: true, updatedAt: now });
  } catch (error) {
    if (error instanceof Unauthorized) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    return NextResponse.json({ error: "The watch party could not be updated." }, { status: 500 });
  }
}
