import { getSessionUser } from "@/lib/auth";
import {
  AiError,
  ROLE_SYSTEMS,
  completeChat,
  getConnection,
  getTask,
  jsonError,
  logTask,
  rateLimit,
  resolveActiveConnection,
  saveTask,
} from "@/lib/ai";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 180;

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Sign in to use AI Studio." }, { status: 401 });
  const { id } = await context.params;
  const task = await getTask(user.id, id);
  if (!task) return Response.json({ error: "Task not found." }, { status: 404 });
  return Response.json({ task });
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Sign in to use AI Studio." }, { status: 401 });
  const limited = rateLimit(`taskrun:${user.id}`, 60, 10 * 60_000);
  if (!limited.ok) return Response.json({ error: `Too many steps. Wait ${limited.retryAfter}s.` }, { status: 429 });

  try {
    const { id } = await context.params;
    const task = await getTask(user.id, id);
    if (!task) throw new AiError("Task not found.", 404);
    if (task.status === "complete") return Response.json({ task, done: true });

    const stepIndex = task.steps.findIndex((step) => step.status === "pending");
    if (stepIndex === -1) {
      task.status = "complete";
      await saveTask(task);
      return Response.json({ task, done: true });
    }
    const step = task.steps[stepIndex];

    if (step.requiresComputer) {
      step.status = "skipped";
      logTask(
        task,
        `Step ${stepIndex + 1} "${step.title}" was not executed. It needs your computer (commands, apps or files). Miraveil cannot do that from the browser. Use agent/miraveil-agent.mjs yourself.`,
      );
      task.status = task.steps.every((item) => item.status !== "pending") ? "complete-partial" : "ready";
      await saveTask(task);
      return Response.json({ task, skipped: true });
    }

    const connection = await resolveActiveConnection(user.id);
    if (!connection) throw new AiError("Connect a model before running steps.", 409);

    const body = (await request.json().catch(() => ({}))) as { connectionId?: unknown };
    const selected =
      typeof body.connectionId === "string" && body.connectionId
        ? await getConnection(user.id, body.connectionId)
        : connection;
    if (!selected) throw new AiError("That connection is not available.", 404);

    step.status = "running";
    logTask(task, `Running step ${stepIndex + 1}: ${step.title}`);
    await saveTask(task);

    const previous = task.steps
      .filter((item) => item.status === "done" && item.result)
      .slice(-3)
      .map((item) => `## ${item.title}\n${item.result?.slice(0, 1200) ?? ""}`)
      .join("\n\n");

    const system = [
      ROLE_SYSTEMS[task.role].system,
      "You are executing one step of an approved plan. Produce the finished result, not another plan.",
      "You cannot browse the web, run commands, open applications or write files. If the step needs that, say so plainly.",
      "Answer in Markdown. Be concrete and complete.",
    ].join("\n");

    const prompt = [
      `Overall goal: ${task.goal}`,
      `Current step ${stepIndex + 1} of ${task.steps.length}: ${step.title}`,
      `Step detail: ${step.detail || "No extra detail."}`,
      previous ? `Previous results:\n${previous}` : "No previous results.",
      "Now produce the result for this step.",
    ].join("\n\n");

    try {
      const result = await completeChat(
        selected,
        [
          { role: "system", content: system },
          { role: "user", content: prompt },
        ],
        { temperature: 0.5, maxTokens: 2200, timeoutMs: 150_000 },
      );
      step.status = "done";
      step.result = result.slice(0, 12_000);
      logTask(task, `Step ${stepIndex + 1} finished (${result.length} characters).`);
    } catch (error) {
      step.status = "failed";
      const message = error instanceof Error ? error.message : "The model failed.";
      logTask(task, `Step ${stepIndex + 1} failed: ${message}`);
      task.status = "error";
      task.updatedAt = new Date().toISOString();
      await saveTask(task);
      return Response.json({ task, error: message });
    }

    task.status = task.steps.some((item) => item.status === "failed")
      ? "error"
      : task.steps.every((item) => item.status === "done" || item.status === "skipped")
        ? "complete"
        : "ready";
    task.updatedAt = new Date().toISOString();
    await saveTask(task);
    return Response.json({ task, done: task.status === "complete" });
  } catch (error) {
    return jsonError(error);
  }
}
