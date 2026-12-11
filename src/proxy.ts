import { NextResponse, type NextRequest } from "next/server";
import { get } from "@/lib/db";

export const config = {
  // The landing page, pricing redirect and account pages are public. API routes,
  // Next assets and brand files stay reachable so a signed-out visitor can sign
  // in. Uploaded files stay behind the gate; a signed-in browser sends its cookie.
  matcher: ["/((?!api|_next|models|brand|favicon.ico|icon.svg|apple-icon|opengraph-image|sw.js|manifest.webmanifest|robots.txt|sitemap.xml).*)"]
};

function hexBytes(hex: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[a-f0-9]{64}$/i.test(hex)) return null;
  const bytes = new Uint8Array(new ArrayBuffer(hex.length / 2));
  for (let index = 0; index < bytes.length; index += 1) bytes[index] = Number.parseInt(hex.slice(index * 2, index * 2 + 2), 16);
  return bytes;
}

async function ownerCookie(value: string | undefined): Promise<boolean> {
  if (!value) return false;
  const [role, signature] = value.split(".");
  if (role !== "owner" || !signature) return false;
  const secret = process.env.AFTERHOUR_SECRET;
  if (!secret) return false;
  const sig = hexBytes(signature);
  if (!sig) return false;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  return crypto.subtle.verify("HMAC", key, sig, new TextEncoder().encode("role:owner"));
}

async function sessionUser(request: NextRequest): Promise<{ id: string; role: string } | undefined> {
  const token = request.cookies.get("ah_session")?.value;
  if (!token) return undefined;
  return get<{ id: string; role: string }>(
    `SELECT u.id, u.role FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token = ? AND s.expires_at > ?`,
    token,
    new Date().toISOString(),
  );
}

function notFound(request: NextRequest) {
  return NextResponse.rewrite(new URL("/not-found", request.url), { status: 404 });
}

async function canSeeUnpublished(request: NextRequest, ownerId: string | null): Promise<boolean> {
  if (!ownerId) return false;
  const user = await sessionUser(request);
  return Boolean(user && user.role === "owner" && user.id === ownerId);
}

async function contentGate(request: NextRequest): Promise<Response | null> {
  const pathname = request.nextUrl.pathname.replace(/\/$/, "");

  if (pathname === "/manga/read") {
    const chapterId = request.nextUrl.searchParams.get("chapterId");
    if (!chapterId) return null;
    const chapter = await get<{
      chapter_published: number;
      manga_published: number;
      owner_id: string | null;
    }>(
      `SELECT c.published AS chapter_published, m.published AS manga_published, m.owner_id
       FROM manga_chapters c JOIN manga m ON m.id = c.manga_id WHERE c.id = ?`,
      chapterId.slice(0, 60),
    );
    if (!chapter) return notFound(request);
    if (Number(chapter.manga_published) !== 1 || Number(chapter.chapter_published) !== 1) {
      if (!(await canSeeUnpublished(request, chapter.owner_id))) return notFound(request);
    }
    return null;
  }

  const match = /^\/(anime|manga)\/(\d+)(?:\/watch)?$/.exec(pathname);
  if (!match) return null;
  const kind = match[1];
  const id = Number(match[2]);
  if (!Number.isInteger(id) || id <= 0) return null;

  const row = await get<{ origin: string; published: number; owner_id: string | null; cover: string | null }>(
    kind === "anime"
      ? "SELECT origin, published, owner_id, NULL AS cover FROM anime WHERE id = ?"
      : "SELECT origin, published, owner_id, cover FROM manga WHERE id = ?",
    id,
  );
  if (!row) return notFound(request);
  // AniList-sourced catalogue rows are public. Only owner-made originals and
  // community uploads need the published check below.
  if (row.origin !== "anilist" && row.origin !== "catalogue") {
    if (Number(row.published) !== 1) {
      if (!(await canSeeUnpublished(request, row.owner_id))) return notFound(request);
    } else {
      // A community series whose cover is project art is public. A private
      // upload cover still needs a signed-in viewer, so it cannot leak.
      const publicCommunity =
        kind === "manga" &&
        row.origin === "community" &&
        Boolean(row.cover) &&
        !String(row.cover).startsWith("/api/uploads/");
      if (!publicCommunity) {
        const user = await sessionUser(request);
        if (!user) {
          const login = new URL("/login", request.url);
          login.searchParams.set("next", `${pathname}${request.nextUrl.search}`);
          return NextResponse.redirect(login);
        }
      }
    }
  }

  if (kind === "anime" && pathname.endsWith("/watch")) {
    const rawEpisode = request.nextUrl.searchParams.get("ep");
    const episodeNumber = Number(rawEpisode);
    if (Number.isInteger(episodeNumber) && episodeNumber > 0) {
      const episode = await get<{ published: number }>(
        "SELECT published FROM series_episodes WHERE anime_id = ? AND number = ?",
        id,
        episodeNumber,
      );
      if (episode && Number(episode.published) !== 1) {
        if (!(await canSeeUnpublished(request, row.owner_id))) return notFound(request);
      }
    }
  }

  return null;
}

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // A signed-out visitor can see the public landing page, the pricing redirect
  // and the account pages. A signed-in visitor who opens an account page goes
  // back to the room. This is the first gate; /admin adds its owner check below.
  let user: { id: string; role: string } | undefined;
  try {
    user = await sessionUser(request);
  } catch (error) {
    console.error("Session check failed", error);
  }
  if (pathname === "/pricing") return NextResponse.redirect(new URL("/", request.url), 308);
  if (pathname === "/login" || pathname === "/signup") {
    return user ? NextResponse.redirect(new URL("/", request.url)) : NextResponse.next();
  }
  if (!user) {
    // The landing page and the public catalogue/detail pages are readable
    // signed out. The content gate below still returns a real 404 for drafts.
    const cleanPath = pathname.replace(/\/$/, "");
    const publicContent =
      /^\/(anime|manga)(\/\d+)?$/.test(cleanPath) ||
      /^\/(anime|manga)(\/\d+)?\/opengraph-image$/.test(cleanPath);
    if (pathname !== "/" && !publicContent) {
      const login = new URL("/login", request.url);
      login.searchParams.set("next", `${request.nextUrl.pathname}${request.nextUrl.search}`);
      return NextResponse.redirect(login);
    }
  }

  if (pathname.startsWith("/admin")) {
    if (!request.cookies.get("ah_session")) {
      const login = new URL("/login", request.url);
      login.searchParams.set("next", request.nextUrl.pathname);
      return NextResponse.redirect(login);
    }
    if (await ownerCookie(request.cookies.get("ah_role")?.value)) return NextResponse.next();
    return new NextResponse(
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>403 · Owner only</title></head><body style="margin:0;background:#05050a;color:#e8e8f0;font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh"><main style="max-width:28rem;padding:2rem;text-align:center"><p style="letter-spacing:.14em;text-transform:uppercase;font-size:.7rem;color:#fbbf24">403 · Forbidden</p><h1 style="font-size:1.8rem;margin:.6rem 0">This desk belongs to the owner.</h1><p style="color:#8b8b9e;line-height:1.6;font-size:.9rem">Your account cannot open the content admin.</p><a href="/" style="display:inline-block;margin-top:1.2rem;padding:.65rem 1rem;border:1px solid #ffffff30;border-radius:.7rem;color:white;text-decoration:none">Back to Miraveil</a></main></body></html>`,
      { status: 403, headers: { "content-type": "text/html; charset=utf-8" } },
    );
  }

  try {
    const gated = await contentGate(request);
    if (gated) return gated;
  } catch (error) {
    console.error("Content visibility check failed", error);
  }
  return NextResponse.next();
}
