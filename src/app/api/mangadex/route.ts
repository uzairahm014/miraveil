import { NextRequest, NextResponse } from "next/server";

const MANGADEX_URL = "https://api.mangadex.org";
const ALLOWED_PATH = /^\/(manga|chapter|at-home\/server)\b/;

export async function GET(request: NextRequest) {
  const path = request.nextUrl.searchParams.get("path") || "";
  if (!ALLOWED_PATH.test(path)) {
    return NextResponse.json({ error: "Unsupported MangaDex path." }, { status: 400 });
  }

  let lastStatus = 0;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, 800));
    try {
      const response = await fetch(`${MANGADEX_URL}${path}`, {
        headers: { Accept: "application/json" },
        cache: "no-store",
      });
      if (response.ok) {
        const data = await response.json();
        return NextResponse.json(data, {
          headers: { "Cache-Control": "private, max-age=120" },
        });
      }
      lastStatus = response.status;
      if (response.status !== 429 && response.status < 500) break;
    } catch {
      lastStatus = 502;
    }
  }

  return NextResponse.json(
    { error: `MangaDex returned HTTP ${lastStatus || 502}.` },
    { status: lastStatus || 502 },
  );
}
