import { NextResponse } from "next/server";
import { requireUser, Unauthorized } from "@/lib/auth";
import { rateLimit } from "@/lib/community";
import { resolveFormFile, storeFile, uploadErrorMessage, UPLOAD_LIMIT_LABEL } from "@/lib/uploads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    if (!rateLimit(`file-upload:${user.id}`, 120, 10 * 60 * 1000)) {
      return NextResponse.json({ error: "Too many uploads. Try again later." }, { status: 429 });
    }
    const form = await request.formData().catch(() => null);
    if (!form) return NextResponse.json({ error: "Expected a multipart form." }, { status: 400 });
    const resolved = await resolveFormFile(form, user.id);
    if ("pending" in resolved) {
      return NextResponse.json(resolved, { status: 202, headers: { "cache-control": "no-store" } });
    }
    if ("stored" in resolved) return Response.json(resolved, { status: 201, headers: { "cache-control": "no-store" } });
    const saved = await storeFile(resolved, user.id);
    return NextResponse.json(
      {
        ...saved,
        limits: UPLOAD_LIMIT_LABEL,
      },
      { status: 201, headers: { "cache-control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof Unauthorized) {
      return NextResponse.json({ error: "Sign in to upload a file." }, { status: 401 });
    }
    const { message, status } = uploadErrorMessage(error);
    return NextResponse.json({ error: message }, { status, headers: { "cache-control": "no-store" } });
  }
}
