import { NextResponse } from "next/server";
import { requireUser, Unauthorized } from "@/lib/auth";
import { getPartyRoom, isPartyMember, leaveParty, partyEnded, setPartyVoice } from "@/lib/party";

export const dynamic = "force-dynamic";

/** Sets the caller's voice-call state (in the call, microphone on) or leaves the room. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const room = await getPartyRoom(id);
    if (!room) return NextResponse.json({ error: "Watch party not found." }, { status: 404 });
    if (partyEnded(room)) return NextResponse.json({ error: "This watch party has ended." }, { status: 410 });
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }
    if (body.leave === true) {
      await leaveParty(id, user.id);
      return NextResponse.json({ ok: true, left: true });
    }
    if (typeof body.inVoice !== "boolean" || typeof body.micOn !== "boolean") {
      return NextResponse.json({ error: "Send the call and microphone state." }, { status: 400 });
    }
    const member = await isPartyMember(id, user.id);
    if (!member) return NextResponse.json({ error: "Open the room again before you join the call." }, { status: 409 });
    await setPartyVoice(id, user.id, body.inVoice, body.micOn);
    return NextResponse.json({ ok: true, inVoice: body.inVoice, micOn: body.micOn });
  } catch (error) {
    if (error instanceof Unauthorized) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    return NextResponse.json({ error: "The voice state could not be saved." }, { status: 500 });
  }
}
