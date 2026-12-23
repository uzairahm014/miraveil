import { NextResponse } from "next/server";
import { fetchAniPmCatalogue } from "@/lib/stream-resolve";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const id = Number(url.searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ ok: false, total: 0, sub: [], dub: [] }, { status: 400 });
  }
  const data = await fetchAniPmCatalogue(id);
  return NextResponse.json(data, {
    headers: { "cache-control": "public, s-maxage=1800, stale-while-revalidate=3600" },
  });
}
