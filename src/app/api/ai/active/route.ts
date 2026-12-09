import { getSessionUser } from "@/lib/auth";
import { getActiveConnectionId, jsonError, setActiveConnection } from "@/lib/ai";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Sign in to use AI Studio." }, { status: 401 });
  try {
    const body = (await request.json()) as { connectionId?: unknown };
    const connectionId = typeof body.connectionId === "string" ? body.connectionId : null;
    await setActiveConnection(user.id, connectionId);
    return Response.json({ activeId: await getActiveConnectionId(user.id) });
  } catch (error) {
    return jsonError(error);
  }
}
