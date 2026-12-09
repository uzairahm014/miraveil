import { NextResponse } from "next/server";
import { listLivelyRows } from "@/lib/wallpapers";

export const dynamic = "force-dynamic";

function absolute(origin: string, path: string | null): string {
  if (!path) return "";
  if (path.startsWith("http")) return path;
  return `${origin}${path.startsWith("/") ? "" : "/"}${path}`;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const ids = (url.searchParams.get("ids") ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  if (!ids.length) {
    return NextResponse.json({ error: "Choose at least one live wallpaper." }, { status: 400 });
  }

  const rows = await listLivelyRows(ids);
  if (!rows.length) {
    return NextResponse.json(
      {
        error:
          "None of these items can be exported. Lively needs a video file that Miraveil is allowed to host: your own uploads or Miraveil originals. Third-party sources are linked, not rehosted.",
      },
      { status: 422 },
    );
  }

  const playlist = rows.map((row) => {
    const thumb = absolute(url.origin, typeof row.thumb_url === "string" ? row.thumb_url : null);
    return {
      AppVersion: "1.0.0.0",
      Title: String(row.title ?? "Miraveil wallpaper"),
      Thumbnail: thumb,
      Preview: thumb,
      Desc: "Exported from Miraveil. You own this file or Miraveil created it.",
      Author: "Miraveil",
      License: "User-owned / Miraveil original",
      Contact: "",
      Type: 0,
      FileName: absolute(url.origin, typeof row.video_url === "string" ? row.video_url : null),
      Arguments: "",
      IsAbsolutePath: true,
      IsPreview: false,
    };
  });

  return new NextResponse(JSON.stringify(playlist, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": 'attachment; filename="miraveil-lively-playlist.json"',
      "cache-control": "no-store",
    },
  });
}
