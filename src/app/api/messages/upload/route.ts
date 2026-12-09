import { requireUser } from "@/lib/auth";
import { jsonError, rateLimit, saveUpload } from "@/lib/community";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    if (!rateLimit(`msg-upload:${user.id}`, 20, 10 * 60 * 1000)) {
      return Response.json({ error: "Too many uploads. Try again later." }, { status: 429 });
    }
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return Response.json({ error: "Choose a file first." }, { status: 400 });
    const saved = await saveUpload(file, "message");
    return Response.json(saved, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
