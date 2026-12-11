import { ImageResponse } from "next/og";
import fs from "node:fs";
import path from "node:path";

export const shareSize = { width: 1200, height: 630 };
export const shareContentType = "image/png";

function artDataUrl(file: string): string {
  const bytes = fs.readFileSync(path.join(process.cwd(), "public", file));
  const mime = file.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg";
  return `data:${mime};base64,${bytes.toString("base64")}`;
}

export function shareImage({
  title,
  kicker,
  art,
  accent = "#67e8f9",
}: {
  title: string;
  kicker: string;
  art: string;
  accent?: string;
}) {
  const safeTitle = title.trim().slice(0, 90) || "Miraveil";
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          color: "#f7f6ff",
          fontFamily: "system-ui, sans-serif",
          backgroundImage: `linear-gradient(90deg, rgba(5,5,10,0.94) 0%, rgba(5,5,10,0.72) 48%, rgba(5,5,10,0.28) 100%), url(${artDataUrl(art)})`,
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 22, letterSpacing: 7, color: accent }}>
          <div
            style={{
              width: 42,
              height: 42,
              borderRadius: 21,
              border: `2px solid ${accent}`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 17,
              color: accent,
            }}
          >
            M
          </div>
          {kicker}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 16, maxWidth: 900 }}>
          <div style={{ fontSize: safeTitle.length > 46 ? 58 : 76, fontWeight: 700, letterSpacing: -2.5, lineHeight: 1.02 }}>
            {safeTitle}
          </div>
          <div style={{ width: 96, height: 4, background: accent, borderRadius: 2 }} />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", fontSize: 22, color: "#d8d6e8" }}>
          <span>Anime · Manga · Community</span>
          <span style={{ color: accent }}>miraveil.vercel.app</span>
        </div>
      </div>
    ),
    shareSize,
  );
}
