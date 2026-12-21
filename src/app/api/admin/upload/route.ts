import { NextResponse } from "next/server";
import { requireOwner, Unauthorized } from "@/lib/auth";
import { jsonError } from "@/lib/community";
import { rateLimit } from "@/lib/community";
import { deleteLocalUpload, resolveFormFile, storeFile, uploadErrorMessage } from "@/lib/uploads";
import { deleteUploadObject } from "@/lib/storage";
import { deleteNodeUpload } from "@/lib/storage-node";
import { get, run } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(request: Request) {
  try {
    const user = await requireOwner();
    const id = new URL(request.url).searchParams.get("id") ?? "";
    if (!/^up_[a-zA-Z0-9]+$/.test(id)) {
      return NextResponse.json({ error: "Invalid upload id." }, { status: 400 });
    }
    const row = await get<{ storage_key: string | null }>(
      "SELECT storage_key FROM uploads WHERE id = ? AND owner_id = ?",
      id,
      user.id,
    );
    await run("DELETE FROM uploads WHERE id = ? AND owner_id = ?", id, user.id);
    await deleteUploadObject(row?.storage_key ?? null);
    await deleteLocalUpload(row?.storage_key ?? null);
    await deleteNodeUpload(row?.storage_key ?? null);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Unauthorized) return NextResponse.json({ error: "Sign in as the owner." }, { status: 401 });
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireOwner();
    if (!rateLimit(`admin-upload:${user.id}`, 15_000, 24 * 60 * 60 * 1000)) {
      return NextResponse.json({ error: "Too many uploads. Try again later." }, { status: 429 });
    }
    const form = await request.formData().catch(() => null);
    if (!form) return NextResponse.json({ error: "Expected a multipart form." }, { status: 400 });
    const allowed = ["image", "audio", "video", "archive", "subtitle"] as const;
    const resolved = await resolveFormFile(form, user.id, [...allowed]);
    if ("pending" in resolved) {
      return NextResponse.json(resolved, { status: 202, headers: { "cache-control": "no-store" } });
    }
    if ("stored" in resolved) return Response.json(resolved, { status: 201, headers: { "cache-control": "no-store" } });
    const saved = await storeFile(resolved, user.id, [...allowed]);
    return NextResponse.json(saved, { status: 201, headers: { "cache-control": "no-store" } });
  } catch (error) {
    if (error instanceof Unauthorized) {
      return NextResponse.json({ error: "Sign in as the owner to upload." }, { status: 401 });
    }
    const { message, status } = uploadErrorMessage(error);
    if (message.startsWith("Only the owner")) return jsonError(error);
    return NextResponse.json({ error: message }, { status, headers: { "cache-control": "no-store" } });
  }
}
