import { NextResponse } from "next/server";
import { requireUser, Unauthorized } from "@/lib/auth";
import { rateLimit } from "@/lib/community";
import { resolveFormFile, storeFile, uploadErrorMessage } from "@/lib/uploads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Private media uploads used by the editor, the manga studio and account
 * covers. Files up to 4 MB arrive in one multipart request. Larger files are
 * sent in 4 MB parts (Vercel caps one function body at 4.5 MB) and are
 * stitched back together here. The returned /api/uploads/<id> URL is only
 * readable by the owner or when the upload is marked shared.
 */
export async function POST(request: Request) {
  try {
    const user = await requireUser();
    if (!rateLimit(`uploads:${user.id}`, 400, 10 * 60 * 1000)) {
      return NextResponse.json(
        { error: "Too many uploads in a short time. Try again shortly." },
        { status: 429 },
      );
    }
    const form = await request.formData().catch(() => null);
    if (!form) return NextResponse.json({ error: "Expected a multipart form." }, { status: 400 });

    const allowed = ["image", "audio", "video"] as const;
    const resolved = await resolveFormFile(form, user.id, [...allowed]);
    if ("pending" in resolved) {
      return NextResponse.json(resolved, { status: 202, headers: { "cache-control": "no-store" } });
    }
    if ("stored" in resolved) {
      return NextResponse.json(resolved, { status: 201, headers: { "cache-control": "no-store" } });
    }
    const saved = await storeFile(resolved, user.id, [...allowed]);
    return NextResponse.json(saved, { status: 201, headers: { "cache-control": "no-store" } });
  } catch (error) {
    if (error instanceof Unauthorized) {
      return NextResponse.json({ error: "Sign in to upload files." }, { status: 401 });
    }
    const { message, status } = uploadErrorMessage(error);
    return NextResponse.json({ error: message }, { status, headers: { "cache-control": "no-store" } });
  }
}
