import { getSessionUser } from "@/lib/auth";
import { AiError, completeChat, jsonError, rateLimit, resolveActiveConnection } from "@/lib/ai";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 180;

const TRANSITIONS = new Set(["fade", "dissolve", "slide", "zoom", "wipe", "flash"]);
const EFFECT_LIMITS = {
  brightness: [0.1, 2],
  contrast: [0.1, 2],
  saturation: [0, 2.5],
  blur: [0, 40],
  glow: [0, 1],
  rgbSplit: [0, 1],
  glitch: [0, 1],
  grain: [0, 1],
  vignette: [0, 1],
  shake: [0, 1],
} as const;
const TRANSFORM_LIMITS = {
  x: [-100, 100],
  y: [-100, 100],
  scale: [0.2, 4],
  rotation: [-180, 180],
} as const;

type ClipContext = { id: string; kind: "video" | "image"; name: string; start: number; duration: number };

function parseObject(answer: string): Record<string, unknown> {
  const unfenced = answer.replace(/^\s*```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "").trim();
  const start = unfenced.indexOf("{");
  const end = unfenced.lastIndexOf("}");
  if (start < 0 || end <= start) throw new AiError("The model did not return a valid edit plan. Try a shorter instruction.", 502);
  try {
    return JSON.parse(unfenced.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    throw new AiError("The model returned malformed JSON. Try again or change the prompt.", 502);
  }
}

function boundedMap<T extends Record<string, readonly [number, number]>>(
  input: unknown,
  limits: T,
): Partial<Record<keyof T, number>> {
  if (!input || typeof input !== "object" || Array.isArray(input)) return {};
  const source = input as Record<string, unknown>;
  const result: Partial<Record<keyof T, number>> = {};
  for (const key of Object.keys(limits) as (keyof T)[]) {
    const value = source[String(key)];
    const [min, max] = limits[key];
    if (typeof value === "number" && Number.isFinite(value)) {
      result[key] = Math.max(min, Math.min(max, value));
    }
  }
  return result;
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Sign in and connect a model to use AI Edit." }, { status: 401 });
  const limited = rateLimit(`editor-ai:${user.id}`, 12, 10 * 60_000);
  if (!limited.ok) return Response.json({ error: `Wait ${limited.retryAfter}s before asking AI Edit again.` }, { status: 429 });

  try {
    const body = (await request.json()) as { prompt?: unknown; clips?: unknown };
    const prompt = typeof body.prompt === "string" ? body.prompt.trim().slice(0, 800) : "";
    if (prompt.length < 8) throw new AiError("Describe the edit you want in at least 8 characters.", 400);
    if (!Array.isArray(body.clips)) throw new AiError("The timeline data is missing.", 400);
    const clips: ClipContext[] = body.clips.slice(0, 120).flatMap((raw) => {
      if (!raw || typeof raw !== "object") return [];
      const clip = raw as Record<string, unknown>;
      const id = typeof clip.id === "string" ? clip.id.slice(0, 80) : "";
      const kind = clip.kind === "video" || clip.kind === "image" ? clip.kind : null;
      const start = Number(clip.start);
      const duration = Number(clip.duration);
      if (!id || !kind || !Number.isFinite(start) || !Number.isFinite(duration) || duration <= 0) return [];
      return [{ id, kind, name: typeof clip.name === "string" ? clip.name.slice(0, 100) : "Clip", start, duration }];
    });
    if (!clips.length) throw new AiError("Add a video or image clip to the timeline first.", 400);

    const connection = await resolveActiveConnection(user.id);
    if (!connection) throw new AiError("Connect a model in AI Studio before using AI Edit.", 409);
    const system = [
      "You are Miraveil's AI video edit assistant. You can only edit the existing visual timeline clips listed by the user.",
      "Return only valid JSON, no markdown: {\"summary\":string,\"edits\":[{\"clipId\":string,\"speed\":number,\"transition\":null|{\"type\":string,\"duration\":number},\"effects\":object,\"transform\":object}]}.",
      "Only include clip IDs from the supplied timeline. Use one edit per clip. Do not invent or add footage, captions, music, or assets.",
      "Allowed transition types: fade, dissolve, slide, zoom, wipe, flash. Transition duration is 0.2 to 2 seconds.",
      "Speed is 0.25 to 4. Effects allowed: brightness 0.1–2, contrast 0.1–2, saturation 0–2.5, blur 0–40, glow 0–1, rgbSplit/glitch/grain/vignette/shake 0–1.",
      "Transform allowed: x/y -100–100, scale 0.2–4, rotation -180–180. Only include properties that should change. Keep the edit coherent and restrained unless the user asks for a strong style.",
      "The clip list contains filenames and timing only. You cannot see or hear the media itself. Never claim that you analyzed the footage.",
    ].join("\n");
    const answer = await completeChat(
      connection,
      [{ role: "system", content: system }, { role: "user", content: JSON.stringify({ prompt, clips }) }],
      { temperature: 0.2, maxTokens: 1800, timeoutMs: 150_000 },
    );
    const parsed = parseObject(answer);
    const validIds = new Set(clips.map((clip) => clip.id));
    const edits = Array.isArray(parsed.edits)
      ? parsed.edits.slice(0, clips.length).flatMap((raw) => {
          if (!raw || typeof raw !== "object") return [];
          const edit = raw as Record<string, unknown>;
          const clipId = typeof edit.clipId === "string" ? edit.clipId : "";
          if (!validIds.has(clipId)) return [];
          const output: Record<string, unknown> = { clipId };
          if (typeof edit.speed === "number" && Number.isFinite(edit.speed)) output.speed = Math.max(0.25, Math.min(4, edit.speed));
          if (edit.transition === null) output.transition = null;
          else if (edit.transition && typeof edit.transition === "object") {
            const transition = edit.transition as Record<string, unknown>;
            if (typeof transition.type === "string" && TRANSITIONS.has(transition.type)) {
              const duration = typeof transition.duration === "number" && Number.isFinite(transition.duration) ? transition.duration : 0.45;
              output.transition = { type: transition.type, duration: Math.max(0.2, Math.min(2, duration)) };
            }
          }
          const effects = boundedMap(edit.effects, EFFECT_LIMITS);
          if (Object.keys(effects).length) output.effects = effects;
          const transform = boundedMap(edit.transform, TRANSFORM_LIMITS);
          if (Object.keys(transform).length) output.transform = transform;
          return [output];
        })
      : [];
    if (!edits.length) throw new AiError("The model did not make any valid timeline edits. Try a clearer prompt.", 502);
    return Response.json({
      summary: typeof parsed.summary === "string" ? parsed.summary.slice(0, 280) : "Applied an AI edit to your visual clips.",
      edits,
      connection: { label: connection.label, model: connection.model },
    });
  } catch (error) {
    return jsonError(error);
  }
}
