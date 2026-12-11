import { requireUser } from "@/lib/auth";
import { jsonError, rateLimit, saveUpload } from "@/lib/community";
import { resolveFormFile } from "@/lib/uploads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    if (!rateLimit(`msg-upload:${user.id}`, 20, 10 * 60 * 1000)) {
      return Response.json({ error: "Too many uploads. Try again later." }, { status: 429 });
    }
    const form = await request.formData();
    const resolved = await resolveFormFile(form, user.id);
    if ("pending" in resolved) return Response.json(resolved, { status: 202 });
    if ("stored" in resolved) return Response.json(resolved, { status: 201, headers: { "cache-control": "no-store" } });
    const saved = await saveUpload(resolved, "message", user.id);
    return Response.json(saved, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
