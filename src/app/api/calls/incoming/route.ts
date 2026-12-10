import { requireUser } from "@/lib/auth";
import { callJsonError, incomingCalls } from "@/lib/calls";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireUser();
    return Response.json({ calls: await incomingCalls(user.id) });
  } catch (error) {
    return callJsonError(error);
  }
}
