import { getSessionUser } from "@/lib/auth";
import { deleteConnection, getConnection, jsonError, updateConnection } from "@/lib/ai";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Sign in to use AI Studio." }, { status: 401 });
  try {
    const { id } = await context.params;
    if (!(await getConnection(user.id, id))) return Response.json({ error: "Connection not found." }, { status: 404 });
    const body = (await request.json()) as Record<string, unknown>;
    const connection = await updateConnection(user.id, id, {
      label: typeof body.label === "string" ? body.label : undefined,
      model: typeof body.model === "string" ? body.model : undefined,
      baseUrl: typeof body.baseUrl === "string" ? body.baseUrl : undefined,
      apiKey: typeof body.apiKey === "string" ? body.apiKey : undefined,
      kind: typeof body.kind === "string" ? body.kind : undefined,
    });
    return Response.json({ connection });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Sign in to use AI Studio." }, { status: 401 });
  try {
    const { id } = await context.params;
    const connection = await getConnection(user.id, id);
    if (!connection) return Response.json({ error: "Connection not found." }, { status: 404 });
    await deleteConnection(user.id, id);
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
