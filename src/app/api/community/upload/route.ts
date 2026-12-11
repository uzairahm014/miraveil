import { requireUser } from "@/lib/auth";
import { awardPoints, jsonError, rateLimit, saveUpload } from "@/lib/community";
import { resolveFormFile } from "@/lib/uploads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SCOPES = new Set(["post", "avatar", "banner"]);

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    if (!rateLimit(`upload:${user.id}`, 20, 10 * 60 * 1000)) {
      return Response.json({ error: "Too many uploads. Try again in a few minutes." }, { status: 429 });
    }
    const form = await request.formData();
    const scopeRaw = String(form.get("scope") ?? "post");
    const scope = SCOPES.has(scopeRaw) ? (scopeRaw as "post" | "avatar" | "banner") : "post";
    const resolved = await resolveFormFile(form, user.id, scope === "avatar" || scope === "banner" ? ["image"] : ["image", "video"]);
    if ("pending" in resolved) return Response.json(resolved, { status: 202 });
    if ("stored" in resolved) return Response.json(resolved, { status: 201, headers: { "cache-control": "no-store" } });
    const saved = await saveUpload(resolved, scope, user.id);
    await awardPoints(user.id, "first_upload", 20, "First upload bonus", user.id);
    return Response.json(saved, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
