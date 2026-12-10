import { NextResponse, type NextRequest } from "next/server";

export const config = {
  matcher: ["/admin/:path*"],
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

export async function middleware(request: NextRequest) {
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
