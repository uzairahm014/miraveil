import { AiError, jsonError, rateLimit } from "@/lib/ai";
import { resolveIntelModel, runIntelligence } from "@/lib/intel";
import { isLabSlug } from "@/lib/labs-catalog";
import { requireLabUser } from "@/lib/labs-server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 120;

const BASE_RULES = [
  "You are a focused assistant inside a Miraveil app.",
  "Answer only what is asked. Be concrete and under 220 words.",
  "Use plain text only: no markdown tables, no code fences unless asked for code.",
  "Never claim to browse the web, run code, or know real-time facts you were not given.",
  "Say plainly when something is opinion or speculation.",
].join(" ");

/** POST { app, system, prompt } asks the user's connected model, or the free Miraveil model. */
export async function POST(request: Request) {
  try {
    const user = await requireLabUser();
    const limited = rateLimit(`labs-ai:${user.id}`, 10, 5 * 60_000);
    if (!limited.ok) throw new AiError(`Slow down. Try again in ${limited.retryAfter} seconds.`, 429);

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) throw new AiError("Send a JSON body.", 400);
    if (!isLabSlug(body.app)) throw new AiError("Unknown app.", 400);
    const prompt = typeof body.prompt === "string" ? body.prompt.trim().slice(0, 4000) : "";
    const system = typeof body.system === "string" ? body.system.trim().slice(0, 1200) : "";
    if (prompt.length < 3) throw new AiError("Write a prompt first.", 400);

    const model = await resolveIntelModel(user.id);
    const text = await runIntelligence({
      model: model.connection,
      system: `${BASE_RULES}${system ? ` ${system}` : ""}`,
      messages: [{ role: "user", content: prompt }],
      temperature: 0.6,
      maxTokens: 700,
    });
    if (!text.trim()) throw new AiError("The model returned an empty answer. Try again.", 502);
    return Response.json({ ok: true, text: text.trim(), model: model.label, builtin: model.builtin });
  } catch (error) {
    return jsonError(error);
  }
}
