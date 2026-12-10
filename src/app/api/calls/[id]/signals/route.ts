import { requireUser } from "@/lib/auth";
import { rateLimit } from "@/lib/community";
import {
  callJsonError,
  getCallRowForUser,
  listSignals,
  postSignal,
  type CallSignalType,
} from "@/lib/calls";

export const dynamic = "force-dynamic";

const SIGNAL_TYPES: CallSignalType[] = ["offer", "answer", "candidate", "hangup", "decline"];

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    const { id } = await params;
    const url = new URL(request.url);
    const raw = Number(url.searchParams.get("since") ?? "0");
    const since = Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 0;
    return Response.json(await listSignals(id, user.id, since), {
      headers: { "cache-control": "no-store" },
    });
  } catch (error) {
    return callJsonError(error);
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    if (!rateLimit(`call-signal:${user.id}`, 400, 10 * 60 * 1000)) {
      return Response.json({ error: "Too many signals. Try again later." }, { status: 429 });
    }
    const { id } = await params;
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return Response.json({ error: "Invalid signal" }, { status: 400 });
    }
    const type = typeof body.type === "string" && SIGNAL_TYPES.includes(body.type as CallSignalType)
      ? (body.type as CallSignalType)
      : null;
    if (!type) return Response.json({ error: "Unknown signal type." }, { status: 400 });
    const payload = typeof body.payload === "string" ? body.payload.slice(0, 200_000) : "";
    if (!payload) return Response.json({ error: "Missing signal payload." }, { status: 400 });

    const call = await getCallRowForUser(id, user.id);
    if (!call) return Response.json({ error: "Call not found" }, { status: 404 });
    const otherUserId = call.caller_id === user.id ? call.callee_id : call.caller_id;
    if (typeof body.toUserId === "string" && body.toUserId !== otherUserId) {
      return Response.json({ error: "Signal recipient is not in this call." }, { status: 400 });
    }
    const result = await postSignal(id, user.id, type, payload);
    return Response.json(result, { status: 201 });
  } catch (error) {
    return callJsonError(error);
  }
}
