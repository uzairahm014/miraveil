import { NextResponse } from "next/server";
import { resolveMuxedSource } from "@/lib/stream-source";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const id = Number(url.searchParams.get("id"));
  const episode = Number(url.searchParams.get("ep"));
  const audioRaw = (url.searchParams.get("audio") || "sub").toLowerCase();
  const audio = audioRaw === "dub" ? "dub" : "sub";
  const server = (url.searchParams.get("server") || "").replace(/[^a-z0-9]/gi, "").slice(0, 16);
  if (!Number.isInteger(id) || id <= 0 || !Number.isFinite(episode) || episode <= 0) {
    return NextResponse.json({ ok: false, error: "Use a valid anime id and episode." }, { status: 400 });
  }

  const source = await resolveMuxedSource(id, Math.floor(episode), audio, server || undefined);
  if (!source) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "No single-file source is available for this episode right now. Try another episode, SUB/DUB or server.",
      },
      { headers: { "cache-control": "no-store" } },
    );
  }
  return NextResponse.json(
    { ok: true, ...source },
    { headers: { "cache-control": "no-store" } },
  );
}
