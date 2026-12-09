import { getSessionUser } from "@/lib/auth";
import { getConnection, jsonError, testConnection } from "@/lib/ai";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Sign in to use AI Studio." }, { status: 401 });
  try {
    const { id } = await context.params;
    const connection = await getConnection(user.id, id);
    if (!connection) return Response.json({ error: "Connection not found." }, { status: 404 });
    const health = await testConnection(connection);
    return Response.json({ health });
  } catch (error) {
    return jsonError(error);
  }
}
