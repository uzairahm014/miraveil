import { getSessionUser } from "@/lib/auth";
import {
  AiError,
  SAFETY_MESSAGE,
  checkPromptSafety,
  chooseDimensions,
  countImagesToday,
  generateImage,
  getGeneratedAsset,
  imageDimensions,
  jsonError,
  listImageJobs,
  rateLimit,
  recordImageJob,
  saveGenerated,
} from "@/lib/ai";
import { imageLimitFor } from "@/lib/premium";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 180;

export async function GET(request: Request) {
  // Public asset stream for generated images (unguessable id in the URL).
  const assetId = new URL(request.url).searchParams.get("asset");
  if (assetId) {
    const id = assetId.slice(0, 80);
    if (!/^img_[a-zA-Z0-9_-]+$/.test(id)) return new Response("Not found", { status: 404 });
    const asset = await getGeneratedAsset(id);
    if (!asset) return new Response("Not found", { status: 404 });
    return new Response(new Uint8Array(Buffer.from(asset.data, "base64")), {
      headers: {
        "content-type": asset.content_type || "image/jpeg",
        "cache-control": "public, max-age=31536000, immutable",
      },
    });
  }
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Sign in to generate images." }, { status: 401 });
  const limit = await imageLimitFor(user.id);
  const used = await countImagesToday(user.id);
  const jobs = await listImageJobs(user.id);
  return Response.json({
    jobs,
    used,
    limit,
    remaining: Math.max(0, limit - used),
    safety: SAFETY_MESSAGE,
  });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Sign in to generate images." }, { status: 401 });
  const limited = rateLimit(`image:${user.id}`, 8, 60_000);
  if (!limited.ok) {
    return Response.json({ error: `Too many generations. Try again in ${limited.retryAfter} seconds.` }, { status: 429 });
  }

  let prompt = "";
  try {
    const body = (await request.json()) as { prompt?: unknown; aspect?: unknown };
    prompt = typeof body.prompt === "string" ? body.prompt.trim().slice(0, 800) : "";
    if (prompt.length < 5) throw new AiError("Describe the image in at least 5 characters.", 400);

    const safety = checkPromptSafety(prompt);
    if (!safety.ok) throw new AiError(safety.reason, 422);

    const limit = await imageLimitFor(user.id);
    const used = await countImagesToday(user.id);
    if (used >= limit) {
      throw new AiError(
        `You have used all ${limit} images for today. The count resets at 00:00 UTC.`,
        429,
      );
    }

    const aspect = typeof body.aspect === "string" ? body.aspect : "square";
    const { width, height } = chooseDimensions(aspect, true);
    const { buffer, contentType } = await generateImage(prompt, width, height);
    const url = await saveGenerated(buffer, contentType);
    await recordImageJob(user.id, prompt, "complete", url, null);
    const nextUsed = used + 1;
    // Report the real pixel size. The image service may return a different size.
    const actual = imageDimensions(buffer);
    return Response.json({
      image: {
        url,
        prompt,
        width: actual.width || width,
        height: actual.height || height,
        createdAt: new Date().toISOString(),
      },
      used: nextUsed,
      limit,
      remaining: Math.max(0, limit - nextUsed),
      safety: SAFETY_MESSAGE,
    });
  } catch (error) {
    if (prompt && !(error instanceof AiError && error.status === 422)) {
      await recordImageJob(user.id, prompt, "failed", null, error instanceof Error ? error.message : "Generation failed");
    }
    return jsonError(error);
  }
}
