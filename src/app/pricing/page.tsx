import type { Metadata } from "next";
import Link from "next/link";
import { Check, Clock3, CreditCard, ShieldCheck, Users } from "lucide-react";
import { getGrowth } from "@/lib/growth";
import { getSessionUser } from "@/lib/auth";
import MemberCounter from "@/components/MemberCounter";
import { PREMIUM_FEATURES } from "@/lib/premium";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "The free plan", description: "Every Miraveil feature is free until the platform reaches 100,000 members." };

const FEATURES = [
  "Anime catalogue, lists, scores and cross-device progress",
  "Manga catalogue and a local CBZ/ZIP reader",
  "Professional multi-track editor with real WebM export",
  "1,790 live wallpaper previews and 4 original stills",
  "Wallpaper, image and video uploads",
  "Live wallpaper Lively playlists for your own files",
  "Batch ZIP downloads for original and user-owned media",
  "Community posts, comments, messages, profiles and rewards",
  "AI Studio with your own model endpoint",
  "Free safe-mode image generation (120 per day)",
  "AI companion with a persistent room and routine",
  "Original music, original clips and the Nightfall game",
  "PC theme pack export for Windows",
];

export default async function PricingPage() {
  const growth = await getGrowth();
  const user = await getSessionUser();
  const billingConfigured = Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_PRICE_ID);

  return (
    <div className="pb-12">
      <header className="mx-auto max-w-3xl pt-8 text-center sm:pt-12">
        <p className="eyebrow">Miraveil access</p>
        <h1 className="display mt-3 text-[clamp(2.6rem,7vw,5.4rem)] leading-[0.9]">
          Everything is free
          <span className="serif block text-gradient">while we grow.</span>
        </h1>
        <p className="mx-auto mt-5 max-w-xl text-[0.88rem] leading-relaxed text-[#b9b9c9]">
          No card. No trial timer. No locked features. Miraveil stays free until the community reaches 100,000 real
          members. Then selected features move to the planned £3/month plan. Everyone who joined before the switch keeps
          full access as a founding member. Nothing is charged automatically.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {user ? (
            <Link href="/settings" className="btn btn-primary btn-lg">Open your settings</Link>
          ) : (
            <Link href="/signup" className="btn btn-primary btn-lg">Join free</Link>
          )}
          <Link href="/anime" className="btn btn-lg">Browse the catalogue</Link>
        </div>
      </header>

      <div className="mt-9 flex justify-center">
        <MemberCounter initial={growth} />
      </div>

      <section className="mx-auto mt-10 grid max-w-5xl gap-4 md:grid-cols-2">
        <div className="panel relative overflow-hidden p-6">
          <div className="absolute right-4 top-4 rounded-full bg-[color:color-mix(in_srgb,var(--t-accent)_18%,transparent)] px-3 py-1 text-[0.62rem] uppercase tracking-[0.18em] text-white">
            Active now
          </div>
          <p className="eyebrow">Miraveil Free</p>
          <p className="display mt-2 text-5xl">£0</p>
          <p className="mt-1 text-[0.72rem] text-[#8b8b9e]">while the member count is below 100,000</p>
          <ul className="mt-5 space-y-2 text-[0.76rem] text-[#c4c4d2]">
            {FEATURES.map((feature) => (
              <li key={feature} className="flex gap-2">
                <Check size={13} className="mt-0.5 shrink-0 text-[#34d399]" /> {feature}
              </li>
            ))}
          </ul>
          <p className="mt-5 flex items-start gap-2 border-t border-white/[0.07] pt-3 text-[0.68rem] leading-relaxed text-[#71728a]">
            <ShieldCheck size={13} className="mt-0.5 shrink-0" />
            Safe mode is always on for image generation. Uncensored generation is not offered. Miraveil does not host anime
            episodes or manga chapters.
          </p>
        </div>

        <div className="panel p-6">
          <div className="flex items-center justify-between">
            <p className="eyebrow">After 100,000 members</p>
            <CreditCard size={15} className="text-[#8b8b9e]" />
          </div>
          <p className="display mt-2 text-5xl">£3<span className="text-xl text-[#61627a]"> / month</span></p>
          <p className="mt-1 text-[0.72rem] text-[#8b8b9e]">post-launch plan · selected features only</p>

          <div className="mt-4 space-y-2 text-[0.74rem] leading-relaxed text-[#a6a6b8]">
            {PREMIUM_FEATURES.map((feature) => (
              <p key={feature.id} className="flex gap-2">
                <Check size={13} className="mt-0.5 shrink-0 text-[color:var(--t-accent-2)]" />
                <span>
                  <span className="text-white">{feature.label}</span>
                  <span className="block text-[0.66rem] text-[#71728a]">
                    {growth.phase === "premium" ? `New accounts: ${feature.freeAfterLaunch}` : `Free now. After launch: ${feature.freeAfterLaunch}`}
                  </span>
                </span>
              </p>
            ))}
          </div>

          <div className="mt-5 space-y-3 text-[0.76rem] leading-relaxed text-[#a6a6b8]">
            <p className="flex gap-2"><Clock3 size={14} className="mt-0.5 shrink-0 text-[color:var(--t-accent-2)]" /> A scheduled check and every counter request count real accounts. No fake counter.</p>
            <p className="flex gap-2"><Users size={14} className="mt-0.5 shrink-0 text-[color:var(--t-accent-2)]" /> When the count reaches {growth.milestone.toLocaleString("en-GB")}, the site changes phase automatically and shows the new plan.</p>
            <p className="flex gap-2"><ShieldCheck size={14} className="mt-0.5 shrink-0 text-[color:var(--t-accent-2)]" /> Nobody is charged automatically. A payment needs your explicit action and Stripe checkout.</p>
          </div>

          <div className="mt-5 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3 text-[0.72rem] text-[#a6a6b8]">
            <p className="font-medium text-white">
              {growth.phase === "premium" ? "The milestone has been reached." : `${growth.remaining.toLocaleString("en-GB")} members to go.`}
            </p>
            <p className="mt-1">
              {billingConfigured
                ? "Billing is configured. The checkout appears only after the milestone and only if you choose it."
                : "Billing is not connected in this build. The selected features change at the milestone, but no payment can be taken until Stripe keys are set."}
            </p>
            <p className="mt-1">
              Accounts created before the switch are founding members and keep the full allowance. This rule is checked
              on the server, not in the browser.
            </p>
          </div>
          <p className="mt-3 text-[0.64rem] leading-relaxed text-[#61627a]">
            This page is the public notice. Miraveil does not enable hidden charges. The free phase and the milestone are
            visible here and on the home page.
          </p>
        </div>
      </section>

      <section className="mx-auto mt-8 max-w-5xl">
        <div className="panel p-5">
          <p className="eyebrow">How the automatic switch works</p>
          <div className="mt-3 grid gap-3 text-[0.74rem] leading-relaxed text-[#a6a6b8] sm:grid-cols-3">
            <div>
              <p className="text-white">1 · Count</p>
              <p className="mt-1">`SELECT COUNT(*)` on the users table. The live counter reads the same number.</p>
            </div>
            <div>
              <p className="text-white">2 · Check</p>
              <p className="mt-1">`/api/growth/tick` runs daily on Vercel, and every counter request also checks the milestone.</p>
            </div>
            <div>
              <p className="text-white">3 · Switch</p>
              <p className="mt-1">At 100,000, the phase flips once, is timestamped in the database, and the plan UI opens. No charge happens without checkout.</p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
