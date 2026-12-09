import { getSessionUser } from "@/lib/auth";
import {
  AiError,
  ROLE_SYSTEMS,
  completeChat,
  createTaskRow,
  getConnection,
  isRoleId,
  jsonError,
  listTasks,
  parsePlan,
  rateLimit,
  resolveActiveConnection,
} from "@/lib/ai";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 180;

export async function GET() {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Sign in to use AI Studio." }, { status: 401 });
  return Response.json({ tasks: await listTasks(user.id) });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Sign in to use AI Studio." }, { status: 401 });
  const limited = rateLimit(`tasks:${user.id}`, 20, 10 * 60_000);
  if (!limited.ok) return Response.json({ error: `Too many task requests. Wait ${limited.retryAfter}s.` }, { status: 429 });

  try {
    const body = (await request.json()) as { connectionId?: unknown; role?: unknown; goal?: unknown };
    const role = isRoleId(body.role) ? body.role : "assistant";
    const goal = typeof body.goal === "string" ? body.goal.trim().slice(0, 2000) : "";
    if (goal.length < 10) throw new AiError("Describe the goal in at least 10 characters.", 400);

    const connection =
      typeof body.connectionId === "string" && body.connectionId
        ? await getConnection(user.id, body.connectionId)
        : await resolveActiveConnection(user.id);
    if (!connection) throw new AiError("Connect a model before building a plan.", 409);

    const plannerSystem = [
      ROLE_SYSTEMS[role].system,
      "You are planning a small, self-contained task for the Miraveil AI workspace.",
      "Return ONLY a JSON array of 3 to 6 steps. No prose, no markdown fences.",
      'Each step is {"title": string, "detail": string, "kind": "analysis"|"code"|"copy"|"command", "requiresComputer": boolean}.',
      'Set requiresComputer=true only for work that needs the user\'s own machine: running commands, opening apps, writing files. Miraveil cannot do those from the browser.',
      "The steps must be doable as text answers from a model. Do not promise web browsing, file writes or computer control.",
    ].join("\n");

    const answer = await completeChat(
      connection,
      [
        { role: "system", content: plannerSystem },
        { role: "user", content: `Goal: ${goal}` },
      ],
      { temperature: 0.2, maxTokens: 1400, timeoutMs: 150_000 },
    );
    const steps = parsePlan(answer);
    const task = await createTaskRow(user.id, role, goal, steps);
    return Response.json({ task, connection: { id: connection.id, label: connection.label, model: connection.model } }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
