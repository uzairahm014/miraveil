import { ImageResponse } from "next/og";

export const alt = "Miraveil — your world after dark";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "68px 76px",
          color: "#f2f1fa",
          background: "radial-gradient(circle at 78% 18%, #312e81 0%, #0b0a18 44%, #05050a 100%)",
          fontFamily: "system-ui, sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 24, letterSpacing: 8, color: "#a5b4fc" }}>
          <div
            style={{
              width: 46,
              height: 46,
              borderRadius: 23,
              border: "2px solid #22d3ee",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 18,
              color: "#22d3ee",
            }}
          >
            M
          </div>
          MIRAVEIL
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ fontSize: 92, fontWeight: 700, letterSpacing: -4, lineHeight: 0.95 }}>Your world</div>
          <div style={{ fontSize: 92, fontStyle: "italic", color: "#67e8f9", letterSpacing: -4, lineHeight: 0.95 }}>
            after dark.
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", fontSize: 24, color: "#c7c5d8" }}>
          <span>Anime · Manga · Editor · Wallpapers · Community · Game · AI</span>
          <span style={{ color: "#a5b4fc" }}>miraveil.vercel.app</span>
        </div>
      </div>
    ),
    size,
  );
}
