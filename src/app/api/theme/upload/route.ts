import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { uid } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const IMAGE = ["image/jpeg", "image/png", "image/webp"];
const VIDEO = ["video/mp4", "video/webm", "video/quicktime"];
const MAX = 40 * 1024 * 1024;

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in to upload a background." }, { status: 401 });

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "No file received." }, { status: 400 });
  if (file.size > MAX) return NextResponse.json({ error: "The file must be under 40 MB." }, { status: 413 });

  const isImage = IMAGE.includes(file.type);
  const isVideo = VIDEO.includes(file.type);
  if (!isImage && !isVideo) {
    return NextResponse.json({ error: "Use JPEG, PNG, WebP, MP4, WebM or MOV." }, { status: 415 });
  }

  const ext = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || (isImage ? "jpg" : "mp4");
  const safeExt = ["jpg", "jpeg", "png", "webp", "mp4", "webm", "mov"].includes(ext) ? ext : isImage ? "jpg" : "mp4";
  const dir = path.join(process.cwd(), "public", "uploads", "theme");
  fs.mkdirSync(dir, { recursive: true });
  const name = `${user.id}-${uid()}.${safeExt}`;
  const buffer = Buffer.from(await file.arrayBuffer());
  fs.writeFileSync(path.join(dir, name), buffer);

  return NextResponse.json({ url: `/uploads/theme/${name}`, kind: isVideo ? "video" : "image", bytes: file.size });
}
