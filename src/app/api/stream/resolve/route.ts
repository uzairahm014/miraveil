import { NextResponse } from "next/server";
import { resolveStream, type StreamCategory } from "@/lib/stream-resolve";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const id = Number(url.searchParams.get("id"));
  const episode = Number(url.searchParams.get("ep"));
  const audioRaw = (url.searchParams.get("audio") || "sub").toLowerCase();
  const audio: StreamCategory = audioRaw === "dub" ? "dub" : "sub";
  const parentHost = (url.searchParams.get("host") || "").replace(/[^a-zA-Z0-9.-]/g, "").slice(0, 100);
  if (!Number.isInteger(id) || id <= 0 || !Number.isFinite(episode) || episode <= 0) {
    return NextResponse.json({ ok: false, candidates: [], catalogue: { ok: false, total: 0, subMax: 0, dubMax: 0 } }, { status: 400 });
  }
  const data = await resolveStream(id, Math.floor(episode), audio, parentHost);
  return NextResponse.json(data, { headers: { "cache-control": "no-store" } });
}
