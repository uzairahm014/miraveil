import { getSessionUser } from "@/lib/auth";
import { AiError, jsonError, rateLimit } from "@/lib/ai";
import {
  countEpisodesToday,
  createAnimeEpisode,
  FREE_EPISODES_PER_DAY,
  listAnimeProjects,
  updateAnimeEpisode,
} from "@/lib/anime-studio";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return Response.json({ error: "Sign in to create an anime." }, { status: 401 });
  }
  try {
    const [projects, usedToday] = await Promise.all([
      listAnimeProjects(user.id),
      countEpisodesToday(user.id),
    ]);
    return Response.json({
      projects,
      usedToday,
      limit: FREE_EPISODES_PER_DAY,
      remaining: Math.max(0, FREE_EPISODES_PER_DAY - usedToday),
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return Response.json({ error: "Sign in to create an anime." }, { status: 401 });
  }
  const limited = rateLimit(`anime:${user.id}`, 3, 60_000);
  if (!limited.ok) {
    return Response.json(
      { error: `Too many episode requests. Try again in ${limited.retryAfter} seconds.` },
      { status: 429 },
    );
  }
  try {
    const body = (await request.json().catch(() => ({}))) as {
      idea?: unknown;
      style?: unknown;
      scenes?: unknown;
      format?: unknown;
      seconds?: unknown;
      track?: unknown;
    };
    const idea = typeof body.idea === "string" ? body.idea : "";
    const style = typeof body.style === "string" ? body.style : "shonen";
    const scenes = typeof body.scenes === "number" ? body.scenes : Number(body.scenes) || 4;
    const format = typeof body.format === "string" ? body.format : undefined;
    const seconds = typeof body.seconds === "number" ? body.seconds : Number(body.seconds) || undefined;
    const track = typeof body.track === "string" ? body.track : undefined;
    if (idea.trim().length < 20) throw new AiError("Describe your idea in at least 20 characters.", 400);
    const project = await createAnimeEpisode(user.id, { idea, style, scenes, format, seconds, track });
    const usedToday = await countEpisodesToday(user.id);
    return Response.json(
      {
        project,
        usedToday,
        limit: FREE_EPISODES_PER_DAY,
        remaining: Math.max(0, FREE_EPISODES_PER_DAY - usedToday),
      },
      { status: 201 },
    );
  } catch (error) {
    return jsonError(error);
  }
}

/** Save storyboard text and music edits without spending a generation. */
export async function PATCH(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return Response.json({ error: "Sign in to edit an episode." }, { status: 401 });
  }
  const limited = rateLimit(`anime-edit:${user.id}`, 30, 60_000);
  if (!limited.ok) {
    return Response.json(
      { error: `Too many saves. Try again in ${limited.retryAfter} seconds.` },
      { status: 429 },
    );
  }
  try {
    const body = (await request.json().catch(() => ({}))) as {
      id?: unknown;
      title?: unknown;
      logline?: unknown;
      track?: unknown;
      scenes?: unknown;
    };
    if (typeof body.id !== "string" || !body.id.trim()) throw new AiError("Episode id is required.", 400);
    const project = await updateAnimeEpisode(user.id, {
      id: body.id,
      title: body.title,
      logline: body.logline,
      track: body.track,
      scenes: body.scenes,
    });
    return Response.json({ project });
  } catch (error) {
    return jsonError(error);
  }
}
