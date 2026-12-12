import type { Metadata } from "next";
import Link from "next/link";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Terms of use",
  description:
    "The rules for using Miraveil: your account, acceptable use, content rights, downloads and how the service can change.",
  alternates: { canonical: "/terms" },
  openGraph: {
    title: "Terms of use · Miraveil",
    description: "The rules for using Miraveil.",
    type: "website",
    siteName: "Miraveil",
    url: "/terms",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "Miraveil terms" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Terms of use · Miraveil",
    description: "The rules for using Miraveil.",
    images: ["/opengraph-image"],
  },
};

const SECTIONS = [
  {
    title: "Your account",
    body: "You need an account to use the library, player, editor, messages, profile and other app pages. Keep your password private. You are responsible for what happens on your account. One person should not use another person's account.",
  },
  {
    title: "Acceptable use",
    body: "Do not upload or share content you do not have the right to share. Do not use Miraveil to harass people, break the law, bypass access controls, or attack the service. Do not scrape private data or attempt to access another member's messages, files or account.",
  },
  {
    title: "Content and rights",
    body: "Anime and manga metadata comes from AniList. Playback uses official provider links, or a file or stream you have the right to use. Miraveil does not host unlicensed episodes or chapters. Work you upload stays yours; you give Miraveil the permission needed to store it and show it on the platform.",
  },
  {
    title: "Downloads and app builds",
    body: "Desktop and mobile builds are provided as they are. Unsigned builds may need extra steps to install. The IPA on the download page is unsigned and cannot be installed on a phone without signing.",
  },
  {
    title: "Availability and changes",
    body: "Features can change while the platform grows. External providers, AniList and your network can affect what is available. Miraveil can suspend an account that breaks these rules.",
  },
  {
    title: "Contact",
    body: "Use the message button on the official Miraveil profile for questions about these terms.",
  },
];

export default function TermsPage() {
  return (
    <div className="mx-auto max-w-3xl pb-16">
      <div className="pt-10">
        <p className="eyebrow">Legal</p>
        <h1 className="display mt-3 text-4xl">Terms of use</h1>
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
        See also the <Link href="/privacy" className="underline decoration-white/25 underline-offset-4">privacy page</Link>.
      </p>
    </div>
  );
}
