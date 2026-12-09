import { NextResponse } from "next/server";
import { get, run, type Row } from "@/lib/db";
import { localAsset } from "@/lib/wallpapers";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as { id?: string } | null;
  const id = body?.id;
  if (!id || typeof id !== "string") {
    return NextResponse.json({ error: "Missing wallpaper id." }, { status: 400 });
  }

  const row = await get<Row>("SELECT * FROM wallpapers WHERE id = ?", id);
  if (!row) return NextResponse.json({ error: "Wallpaper not found." }, { status: 404 });

  const asset = localAsset(row);
  if (asset) {
    await run("UPDATE wallpapers SET downloads = downloads + 1 WHERE id = ?", id);
    return NextResponse.json({ url: asset, name: `${String(row.title ?? "wallpaper")}`.replace(/[^\w -]/g, "").trim() || "wallpaper", counted: true });
  }

  const source = typeof row.source_url === "string" && row.source_url ? row.source_url : null;
  return NextResponse.json({
    external: source,
    sourceOnly: true,
    counted: false,
    note: "This wallpaper is hosted by a third-party creator. Miraveil does not rehost or proxy it.",
  });
}
