import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Users } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { referralSummary } from "@/lib/growth-analytics";
import ShareRow from "@/components/growth/ShareRow";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Invite friends",
  description: "Share your Miraveil link and see visits and verified sign-ups.",
  robots: { index: false, follow: false },
};

export default async function InvitePage() {
  const user = await requireUser();
  const summary = await referralSummary(user.id);

  return (
    <div className="mx-auto max-w-3xl pb-12 pt-6">
      <Link href="/profile" className="inline-flex items-center gap-1.5 text-[0.72rem] text-[#a6a6b8] hover:text-white">
        <ArrowLeft size={13} /> Profile
      </Link>
      <header className="mt-6">
        <p className="eyebrow flex items-center gap-1.5"><Users size={11} /> Invite</p>
        <h1 className="display mt-2 text-[clamp(2rem,6vw,3.4rem)]">Bring a friend into the night.</h1>
        <p className="mt-2 max-w-2xl text-[0.82rem] leading-relaxed text-[#8b8b9e]">
          Your link counts a visit once per browser each month. A sign-up is credited after the new account is created. Miraveil does not verify email addresses yet, so a throwaway account can still count. Self-visits and bots are not counted.
        </p>
      </header>

      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        <div className="panel p-4">
          <p className="display text-3xl">{summary.visits}</p>
          <p className="text-[0.72rem] text-[#8b8b9e]">Referral visits</p>
        </div>
        <div className="panel p-4">
          <p className="display text-3xl">{summary.signups}</p>
          <p className="text-[0.72rem] text-[#8b8b9e]">Credited sign-ups</p>
        </div>
        <div className="panel p-4">
          <p className="display text-3xl">{summary.code}</p>
          <p className="text-[0.72rem] text-[#8b8b9e]">Your code</p>
        </div>
      </div>

      <div className="panel mt-4 p-4">
        <p className="text-[0.74rem] text-[#c2c2d4]">Your link</p>
        <p className="mt-1 break-all rounded-lg border border-white/10 bg-[#0b0b13] px-3 py-2 text-[0.74rem] text-[color:var(--t-accent-2)]">
          {summary.link}
        </p>
        <div className="mt-3">
          <ShareRow path={`/?ref=${summary.code}`} title="Miraveil — your world after dark" text="Anime, manga, an editor and a companion room. Come and look." />
        </div>
        <p className="mt-3 text-[0.68rem] leading-relaxed text-[#71728a]">
          No rewards, points or prizes are promised for invites. The counter exists so you can see if a post worked.
        </p>
      </div>
    </div>
  );
}
