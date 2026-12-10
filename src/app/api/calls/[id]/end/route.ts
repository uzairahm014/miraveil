import { requireUser } from "@/lib/auth";
import { rateLimit } from "@/lib/community";
import { callJsonError, endCall } from "@/lib/calls";

export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    if (!rateLimit(`call-end:${user.id}`, 60, 10 * 60 * 1000)) {
      return Response.json({ error: "Too many attempts. Try again later." }, { status: 429 });
    }
    const { id } = await params;
    const body = await request.json().catch(() => null);
    const reason = body && typeof body.reason === "string" ? body.reason : "hangup";
    return Response.json({ call: await endCall(id, user.id, reason) });
  } catch (error) {
    return callJsonError(error);
  }
}
