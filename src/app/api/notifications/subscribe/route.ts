import { requireUser } from "@/lib/auth";
import { jsonError } from "@/lib/community";
import { removePushSubscription, savePushSubscription } from "@/lib/notifications";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json().catch(() => null);
    const subscription = body?.subscription;
    if (
      !subscription ||
      typeof subscription.endpoint !== "string" ||
      typeof subscription.keys?.p256dh !== "string" ||
      typeof subscription.keys?.auth !== "string"
    ) {
      return Response.json({ error: "Invalid push subscription." }, { status: 400 });
    }
    const saved = await savePushSubscription(
      user.id,
      {
        endpoint: subscription.endpoint,
        p256dh: subscription.keys.p256dh,
        auth: subscription.keys.auth,
      },
      request.headers.get("user-agent"),
    );
    if (!saved.ok) return Response.json({ error: "Invalid push subscription keys." }, { status: 400 });
    return Response.json({ ok: true }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json().catch(() => null);
    const endpoint = typeof body?.endpoint === "string" ? body.endpoint.slice(0, 2000) : "";
    if (!endpoint) return Response.json({ error: "Missing endpoint." }, { status: 400 });
    await removePushSubscription(user.id, endpoint);
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
