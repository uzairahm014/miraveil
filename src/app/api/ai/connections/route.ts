import { getSessionUser } from "@/lib/auth";
import {
  createConnection,
  getActiveConnectionId,
  initAi,
  jsonError,
  listConnections,
  rateLimit,
} from "@/lib/ai";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Sign in to use AI Studio." }, { status: 401 });
  await initAi();
  return Response.json({
    connections: await listConnections(user.id),
    activeId: await getActiveConnectionId(user.id),
  });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Sign in to use AI Studio." }, { status: 401 });
  const limited = rateLimit(`connections:${user.id}`, 12, 10 * 60_000);
  if (!limited.ok) return Response.json({ error: `Too many attempts. Try again in ${limited.retryAfter}s.` }, { status: 429 });
  try {
    const body = (await request.json()) as Record<string, unknown>;
    if (!body || typeof body !== "object") return Response.json({ error: "Invalid request." }, { status: 400 });
    const connection = await createConnection(user.id, {
      label: typeof body.label === "string" ? body.label : undefined,
      kind: typeof body.kind === "string" ? body.kind : undefined,
      baseUrl: typeof body.baseUrl === "string" ? body.baseUrl : undefined,
      model: typeof body.model === "string" ? body.model : undefined,
      apiKey: typeof body.apiKey === "string" ? body.apiKey : undefined,
    });
    return Response.json({ connection, activeId: await getActiveConnectionId(user.id) }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
