import type { Metadata } from "next";
import Link from "next/link";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Privacy",
  description:
    "What Miraveil stores, why it stores it, how long it keeps it and how to export or delete your account data.",
  alternates: { canonical: "/privacy" },
  openGraph: {
    title: "Privacy · Miraveil",
    description: "What Miraveil stores and how to control it.",
    type: "website",
    siteName: "Miraveil",
    url: "/privacy",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "Miraveil privacy" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Privacy · Miraveil",
    description: "What Miraveil stores and how to control it.",
    images: ["/opengraph-image"],
  },
};

const SECTIONS = [
  {
    title: "What we store",
    body: "Your account details (email, handle, display name and a password hash), your session, your library and watch or reading progress, editor projects, posts, comments, messages, call records, points and theme settings. Passwords are hashed with scrypt and are never stored in plain text.",
  },
  {
    title: "Cookies",
    body: "Miraveil uses one HTTP-only session cookie to keep you signed in. It does not use advertising cookies or third-party tracking scripts.",
  },
  {
    title: "Visit counts",
    body: "Public pages count a view with a salted one-way hash of the network address and browser string. The hash changes every month. The full address is not stored, the hash cannot be reversed and it is not used to follow you across other sites. Only the referring site's hostname is kept, never the full address or a search query. Your browser's Do Not Track setting stops the count. A referral link is remembered in your browser so a later sign-up can be credited once.",
  },
  {
    title: "Third parties",
    body: "Anime and manga details come from AniList. The site is hosted on Vercel and the database is hosted by the database provider in the deployment settings. Official provider links open the provider's own site, which has its own privacy policy.",
  },
  {
    title: "Calls and messages",
    body: "Text messages and call history are stored so both people can see the conversation. Voice and video media travel peer to peer and are not recorded by Miraveil. A TURN relay, when configured, forwards encrypted media and does not store it.",
  },
  {
    title: "Your controls",
    body: "You can export your account data from settings and delete your account. Deletion removes your account and the content that belongs to it. Some records may stay in backups for a short time.",
  },
  {
    title: "Contact",
    body: "Use the message button on the official Miraveil profile for privacy questions.",
  },
];

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl pb-16">
      <div className="pt-10">
        <p className="eyebrow">Legal</p>
        <h1 className="display mt-3 text-4xl">Privacy</h1>
        <p className="mt-2 text-[0.72rem] text-[#61627a]">Last updated 12 December 2026</p>
      </div>
      <div className="mt-8 space-y-3">
        {SECTIONS.map((section) => (
          <section key={section.title} className="panel p-5">
            <h2 className="text-[0.95rem] font-medium">{section.title}</h2>
            <p className="mt-2 text-[0.82rem] leading-relaxed text-[#a6a6b8]">{section.body}</p>
          </section>
        ))}
      </div>
      <p className="mt-8 text-[0.72rem] text-[#61627a]">
        See also the <Link href="/terms" className="underline decoration-white/25 underline-offset-4">terms of use</Link>.
      </p>
    </div>
  );
}
