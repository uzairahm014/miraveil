import { getSessionUser } from "@/lib/auth";
import { recordActivity, type ActivityKind } from "@/lib/activity";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const KINDS: ActivityKind[] = ["play", "page_read"];

/** A quiet beacon. The public UI never shows the result. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { kind?: unknown; ref?: unknown } | null;
  const kind = KINDS.includes(body?.kind as ActivityKind) ? (body?.kind as ActivityKind) : null;
  if (!kind) return Response.json({ ok: false }, { status: 400 });
  const user = await getSessionUser().catch(() => null);
  await recordActivity(kind, typeof body?.ref === "string" ? body.ref : null, user?.id ?? null);
  return Response.json({ ok: true }, { headers: { "cache-control": "no-store" } });
}
