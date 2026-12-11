import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { resolveFormFile, storeFile, uploadErrorMessage } from "@/lib/uploads";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in to upload a background." }, { status: 401 });

  try {
    const form = await request.formData().catch(() => null);
    if (!form) return NextResponse.json({ error: "No file received." }, { status: 400 });
    const resolved = await resolveFormFile(form, user.id, ["image", "video"]);
    if ("pending" in resolved) return NextResponse.json(resolved, { status: 202 });
    if ("stored" in resolved) return Response.json(resolved, { status: 201, headers: { "cache-control": "no-store" } });
    const saved = await storeFile(resolved, user.id, ["image", "video"]);
    return NextResponse.json({ url: saved.url, kind: saved.kind, bytes: saved.bytes, mime: saved.mime });
  } catch (error) {
    const { message, status } = uploadErrorMessage(error);
    return NextResponse.json({ error: message }, { status });
  }
}
