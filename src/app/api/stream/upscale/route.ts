import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Real-time 4K episode upscaler profile.
 *
 * Every anime episode played in the Miraveil player is upscaled to 3840 x 2160
 * on the viewer's own GPU while it plays. This endpoint tells the player which
 * pipeline to use. No video is uploaded or stored.
 */
const PROFILE = {
  engine: "webgl2-realtime",
  shader: "catmull-rom-bicubic-cas",
  target: { width: 3840, height: 2160, label: "4K UHD" },
  scaleMode: "contain",
  sharpen: 0.65,
  fallback: "native-video",
  note: "Upscales any episode to 4K in real time on the viewer's computer. No frames leave the device.",
};

export async function GET(request: Request) {
  const url = new URL(request.url);
  const ref = url.searchParams.get("ref") ?? "";
  return NextResponse.json(
    {
      ok: true,
      ...PROFILE,
      ref: ref.slice(0, 80),
      checkedAt: new Date().toISOString(),
    },
    { headers: { "cache-control": "no-store" } },
  );
}
