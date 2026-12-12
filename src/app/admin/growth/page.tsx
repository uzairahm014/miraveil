import Link from "next/link";
import { BarChart3, Download, Search, Users } from "lucide-react";
import { requireOwner } from "@/lib/auth";
import { growthSummary } from "@/lib/growth-analytics";

export const dynamic = "force-dynamic";

function Card({ label, value, note }: { label: string; value: number; note?: string }) {
  return (
    <div className="panel p-4">
      <p className="display text-3xl">{value.toLocaleString("en-GB")}</p>
      <p className="mt-1 text-[0.74rem] text-[#c2c2d4]">{label}</p>
      {note ? <p className="mt-0.5 text-[0.66rem] text-[#71728a]">{note}</p> : null}
    </div>
  );
}

export default async function GrowthDeskPage() {
  await requireOwner();
  const data = await growthSummary();
  const conversion = data.month > 0 ? Math.round((data.signupsMonth / data.month) * 1000) / 10 : 0;

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="eyebrow flex items-center gap-1.5"><BarChart3 size={11} /> Growth desk</p>
          <p className="mt-1 text-[0.78rem] text-[#8b8b9e]">First-party counts from the last 30 days. No cookies and no third-party scripts.</p>
        </div>
        <Link href="/admin/marketing" className="btn btn-sm"><Download size={13} /> Marketing kit</Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card label="Visitors today" value={data.today} />
        <Card label="Visitors this week" value={data.week} />
        <Card label="Visitors this month" value={data.month} />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Card label="Sign-ups today" value={data.signupsToday} />
        <Card label="Sign-ups this week" value={data.signupsWeek} />
        <Card label="Sign-ups this month" value={data.signupsMonth} />
        <Card label="Returning visitors (30 days)" value={data.returning} />
        <Card label="Visit-to-sign-up rate" value={conversion} note="per cent of monthly visitors" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="panel p-4">
          <p className="eyebrow flex items-center gap-1.5"><Users size={11} /> Traffic sources</p>
          {data.sources.length === 0 ? (
            <p className="mt-2 text-[0.76rem] text-[#8b8b9e]">No visits recorded yet. Open a public page to create the first row.</p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {data.sources.map((row) => (
                <li key={row.source} className="flex items-center justify-between gap-2 text-[0.76rem]">
                  <span className="text-[#c2c2d4]">{row.source}</span>
                  <span className="text-white">{row.c}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="panel p-4">
          <p className="eyebrow">Most viewed pages</p>
          {data.pages.length === 0 ? (
            <p className="mt-2 text-[0.76rem] text-[#8b8b9e]">No page views yet.</p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {data.pages.map((row) => (
                <li key={row.path} className="flex items-center justify-between gap-2 text-[0.76rem]">
                  <Link href={row.path} className="truncate text-[#c2c2d4] hover:text-white">{row.path}</Link>
                  <span className="text-white">{row.c}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="panel p-4">
        <p className="eyebrow flex items-center gap-1.5"><Users size={11} /> Referrals</p>
        <p className="mt-1 text-[0.7rem] text-[#71728a]">{data.referralTotal} tracked referral visits in total.</p>
        {data.referrals.length === 0 ? (
          <p className="mt-2 text-[0.76rem] text-[#8b8b9e]">No referral codes yet. Each user gets one on the invite page.</p>
        ) : (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-left text-[0.74rem]">
              <thead className="text-[#71728a]">
                <tr>
                  <th className="py-1">User</th>
                  <th className="py-1">Code</th>
                  <th className="py-1">Visits</th>
                  <th className="py-1">Sign-ups</th>
                </tr>
              </thead>
              <tbody>
                {data.referrals.map((row) => (
                  <tr key={row.code} className="border-t border-white/[0.06]">
                    <td className="py-1.5 text-[#c2c2d4]">@{row.handle}</td>
                    <td className="py-1.5 text-[#8b8b9e]">{row.code}</td>
                    <td className="py-1.5 text-white">{row.visits}</td>
                    <td className="py-1.5 text-white">{row.signups}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel p-4">
        <p className="eyebrow flex items-center gap-1.5"><Search size={11} /> Search visibility</p>
        <p className="mt-2 text-[0.76rem] leading-relaxed text-[#8b8b9e]">
          The sitemap and robots file are live. Impressions, clicks and search queries need Google Search Console and Bing Webmaster Tools connected to the owner&apos;s account. This dashboard does not invent those numbers.
        </p>
        <div className="mt-2 flex flex-wrap gap-2 text-[0.72rem]">
          <a className="btn btn-sm" href="/sitemap.xml" target="_blank" rel="noreferrer">Open sitemap</a>
          <a className="btn btn-sm" href="/robots.txt" target="_blank" rel="noreferrer">Open robots.txt</a>
          <a className="btn btn-sm" href="https://search.google.com/search-console" target="_blank" rel="noreferrer">Search Console</a>
          <a className="btn btn-sm" href="https://www.bing.com/webmasters" target="_blank" rel="noreferrer">Bing Webmaster</a>
        </div>
      </section>

      <section className="panel p-4">
        <p className="eyebrow">Latest feedback</p>
        {data.feedback.length === 0 ? (
          <p className="mt-2 text-[0.76rem] text-[#8b8b9e]">No messages yet.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {data.feedback.map((item) => (
              <li key={item.id} className="rounded-xl border border-white/[0.07] p-3">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <p className="text-[0.78rem] text-white">{item.subject}</p>
                  <span className="chip text-[0.6rem]">{item.kind}</span>
                </div>
                <p className="mt-1 text-[0.72rem] text-[#8b8b9e]">{item.body}</p>
                <p className="mt-1 text-[0.62rem] text-[#61627a]">
                  {item.handle ? `@${item.handle} · ` : ""}
                  {new Date(item.created_at).toLocaleDateString("en-GB")}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
