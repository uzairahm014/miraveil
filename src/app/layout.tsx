import type { Metadata, Viewport } from "next";
import { Inter, Sora, Instrument_Serif } from "next/font/google";
import "./globals.css";
import Providers from "@/components/Providers";
import Shell from "@/components/Shell";
import MiniPlayer from "@/components/MiniPlayer";
import ViewportFit from "@/components/ViewportFit";
import { getSessionUser, publicUser } from "@/lib/auth";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const sora = Sora({ subsets: ["latin"], variable: "--font-sora", display: "swap" });
const instrument = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: "italic",
  variable: "--font-instrument",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Miraveil — Your world after dark.",
    template: "%s · Miraveil",
  },
  description:
    "Miraveil is a night-side entertainment platform: anime, manga, a professional editor, wallpapers, community, music, an original game and AI in one place.",
  applicationName: "Miraveil",
  keywords: [
    "anime",
    "manga",
    "anime editor",
    "AMV editor",
    "live wallpapers",
    "anime community",
    "anime game",
    "AI companion",
    "Miraveil",
  ],
  twitter: {
    card: "summary_large_image",
    title: "Miraveil — Your world after dark.",
    description: "Anime, editing, wallpapers, community, music and an original game. Free while we grow.",
  },
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://127.0.0.1:4310"),
  openGraph: {
    title: "Miraveil — Your world after dark.",
    description: "Anime, editing, wallpapers, community, music and an original game. After dark, it is all yours.",
    type: "website",
    siteName: "Miraveil",
  },
  icons: { icon: "/icon.svg", apple: "/apple-icon" },
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  themeColor: "#05050a",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  return (
    <html lang="en" className={`${inter.variable} ${sora.variable} ${instrument.variable}`} suppressHydrationWarning>
      <body>
        <ViewportFit />
        <div className="world" aria-hidden>
          <div className="aurora a1" />
          <div className="aurora a2" />
          <div className="aurora a3" />
        </div>
        <Providers>
          <Shell user={user ? publicUser(user) : null} serverless={Boolean(process.env.VERCEL)}>{children}</Shell>
          <MiniPlayer />
        </Providers>
      </body>
    </html>
  );
}
