import { requireUser } from "@/lib/auth";
import { awardPoints, jsonError, rateLimit, saveUpload } from "@/lib/community";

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
    const file = form.get("file");
    const scopeRaw = String(form.get("scope") ?? "post");
    const scope = SCOPES.has(scopeRaw) ? (scopeRaw as "post" | "avatar" | "banner") : "post";
    if (!(file instanceof File)) return Response.json({ error: "Choose a file first." }, { status: 400 });
    const saved = await saveUpload(file, scope);
    await awardPoints(user.id, "first_upload", 20, "First upload bonus", user.id);
    return Response.json(saved, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
