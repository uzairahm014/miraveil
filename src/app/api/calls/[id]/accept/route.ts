import { requireUser } from "@/lib/auth";
import { rateLimit } from "@/lib/community";
import { acceptCall, callJsonError } from "@/lib/calls";

export const dynamic = "force-dynamic";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser();
    if (!rateLimit(`call-accept:${user.id}`, 30, 10 * 60 * 1000)) {
      return Response.json({ error: "Too many attempts. Try again later." }, { status: 429 });
    }
    const { id } = await params;
    return Response.json({ call: await acceptCall(id, user.id) });
  } catch (error) {
    return callJsonError(error);
  }
}
