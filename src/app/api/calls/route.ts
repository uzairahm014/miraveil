import { requireUser } from "@/lib/auth";
import { rateLimit } from "@/lib/community";
import { callJsonError, createCall, type CallKind } from "@/lib/calls";
import { notifyUser } from "@/lib/notifications";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    if (!rateLimit(`call:${user.id}`, 20, 60 * 60 * 1000)) {
      return Response.json({ error: "Too many calls. Try again later." }, { status: 429 });
    }
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return Response.json({ error: "Invalid request" }, { status: 400 });
    }
    const threadId = typeof body.threadId === "string" ? body.threadId : "";
    const kind = body.kind === "video" ? "video" : body.kind === "voice" ? "voice" : null;
    if (!threadId || !kind) return Response.json({ error: "Choose a conversation and call type." }, { status: 400 });
    const call = await createCall(user.id, threadId, kind as CallKind);
    try {
      await notifyUser({
        userId: call.callee.id,
        kind: "call",
        title: `Incoming ${call.kind} call`,
        body: `${call.caller.displayName} is calling you`,
        href: `/messages?thread=${encodeURIComponent(threadId)}`,
        requireInteraction: true,
      });
    } catch (error) {
      console.error("Call notification failed", error instanceof Error ? error.message : error);
    }
    return Response.json({ call }, { status: 201 });
  } catch (error) {
    return callJsonError(error);
  }
}
