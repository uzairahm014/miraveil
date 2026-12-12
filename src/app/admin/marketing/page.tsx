import Link from "next/link";
import { Download, Megaphone } from "lucide-react";
import { requireOwner } from "@/lib/auth";
import { all } from "@/lib/db";
import { buildPostIdeas, type KitManga, type KitTitle } from "@/lib/marketing-kit";

export const dynamic = "force-dynamic";

export default async function MarketingPage() {
  await requireOwner();
  const [anime, manga] = await Promise.all([
    all<KitTitle>("SELECT title, title_english, year FROM anime WHERE published = 1 ORDER BY popularity DESC, id LIMIT 8"),
    all<KitManga>("SELECT title, title_english FROM manga WHERE published = 1 ORDER BY popularity DESC, id LIMIT 6"),
  ]);
  const ideas = buildPostIdeas(anime, manga);

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="eyebrow flex items-center gap-1.5"><Megaphone size={11} /> Organic marketing</p>
          <p className="mt-1 text-[0.78rem] text-[#8b8b9e]">
            Seven post drafts built from the real catalogue. Nothing posts automatically. You copy, record and publish.
          </p>
        </div>
        <a href="/api/growth/marketing-kit" className="btn btn-sm" download>
          <Download size={13} /> Download kit (.txt)
        </a>
      </div>

      <div className="grid gap-3">
        {ideas.map((idea) => (
          <article key={idea.day} className="panel p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[0.78rem] text-white">Day {idea.day} · {idea.platform}</p>
              <span className="chip text-[0.62rem]">{idea.format}</span>
            </div>
            <p className="mt-2 text-[0.82rem] text-[color:var(--t-accent-2)]">{idea.hook}</p>
            <p className="mt-1 text-[0.76rem] leading-relaxed text-[#c2c2d4]">{idea.caption}</p>
            {idea.hashtags ? <p className="mt-1 text-[0.7rem] text-[#8b8b9e]">{idea.hashtags}</p> : null}
            <p className="mt-1 break-all text-[0.66rem] text-[#71728a]">{idea.action}</p>
          </article>
        ))}
      </div>

      <div className="panel p-4">
        <p className="eyebrow">Rules for this kit</p>
        <ul className="mt-2 space-y-1 text-[0.74rem] leading-relaxed text-[#8b8b9e]">
          <li>No paid ads, bought followers, bots or fake reviews.</li>
          <li>No auto-posting. You press publish on every post.</li>
          <li>Show only features that are live that day. Do not promise streams or builds that are not connected.</li>
          <li>Read each community&apos;s rules before posting a link. One honest post beats ten copied ones.</li>
        </ul>
        <p className="mt-2 text-[0.7rem] text-[#71728a]">
          Search Console and Bing Webmaster numbers appear only after the owner connects those accounts.{" "}
          <Link href="/admin/growth" className="text-[color:var(--t-accent-2)] hover:text-white">Back to growth desk</Link>
        </p>
      </div>
    </div>
  );
}
