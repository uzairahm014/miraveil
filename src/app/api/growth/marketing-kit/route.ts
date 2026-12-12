import { Forbidden, requireOwner, Unauthorized } from "@/lib/auth";
import { all } from "@/lib/db";
import { buildMarketingKit, type KitManga, type KitTitle } from "@/lib/marketing-kit";

export const dynamic = "force-dynamic";

export async function GET() {
  const owner = await requireOwner().catch((error) => {
    if (error instanceof Unauthorized) return "anon" as const;
    if (error instanceof Forbidden) return "member" as const;
    throw error;
  });
  if (owner === "anon") return Response.json({ error: "Sign in first." }, { status: 401 });
  if (owner === "member") return Response.json({ error: "Owner only." }, { status: 403 });
  const [anime, manga] = await Promise.all([
    all<KitTitle>("SELECT title, title_english, year FROM anime WHERE published = 1 ORDER BY popularity DESC, id LIMIT 8"),
    all<KitManga>("SELECT title, title_english FROM manga WHERE published = 1 ORDER BY popularity DESC, id LIMIT 6"),
  ]);
  const kit = buildMarketingKit(anime, manga);
  return new Response(kit, {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "content-disposition": 'attachment; filename="miraveil-marketing-kit.txt"',
      "cache-control": "no-store",
    },
  });
}
