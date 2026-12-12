import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, MessageSquarePlus } from "lucide-react";
import { all } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import FeedbackForm from "@/components/growth/FeedbackForm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Feedback and beta",
  description: "Send Miraveil feedback, feature requests, bug reports or a beta tester request.",
  robots: { index: false, follow: false },
};

export default async function FeedbackPage() {
  const user = await requireUser();
  const mine = await all<{ id: string; kind: string; subject: string; body: string; status: string; created_at: string }>(
    "SELECT id, kind, subject, body, status, created_at FROM feedback WHERE user_id = ? ORDER BY created_at DESC LIMIT 8",
    user.id,
  );
  const discord = process.env.NEXT_PUBLIC_DISCORD_URL?.trim();

  return (
    <div className="mx-auto max-w-3xl pb-12 pt-6">
      <Link href="/community" className="inline-flex items-center gap-1.5 text-[0.72rem] text-[#a6a6b8] hover:text-white">
        <ArrowLeft size={13} /> Community
      </Link>
      <header className="mt-6">
        <p className="eyebrow flex items-center gap-1.5"><MessageSquarePlus size={11} /> Talk to the build</p>
        <h1 className="display mt-2 text-[clamp(2rem,6vw,3.4rem)]">Feedback, features, bugs, beta.</h1>
        <p className="mt-2 max-w-2xl text-[0.82rem] leading-relaxed text-[#8b8b9e]">
          One form for the four things that help most. It goes to the owner only. Do not paste passwords or private data.
        </p>
      </header>

      <div className="mt-5 grid gap-4">
        <FeedbackForm />

        {discord ? (
          <a href={discord} target="_blank" rel="noreferrer noopener" className="panel flex items-center justify-between gap-3 p-4 hover:border-white/25">
            <span className="text-[0.8rem] text-[#c2c2d4]">Official Discord</span>
            <span className="text-[0.72rem] text-[color:var(--t-accent-2)]">Join</span>
          </a>
        ) : (
          <p className="panel p-4 text-[0.74rem] leading-relaxed text-[#8b8b9e]">
            The official Discord invite is not set yet. Add it as <code>NEXT_PUBLIC_DISCORD_URL</code> and this card becomes a join link. No invite was invented.
          </p>
        )}

        <section>
          <p className="eyebrow">Your recent messages</p>
          {mine.length === 0 ? (
            <p className="mt-2 text-[0.78rem] text-[#8b8b9e]">Nothing sent yet.</p>
          ) : (
            <ul className="mt-2 space-y-2">
              {mine.map((item) => (
                <li key={item.id} className="panel p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[0.8rem] text-white">{item.subject}</p>
                    <span className="chip text-[0.62rem]">{item.kind}</span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-[0.74rem] text-[#8b8b9e]">{item.body}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
