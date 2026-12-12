import type { Metadata } from "next";
import { getSessionUser, publicUser } from "@/lib/auth";
import { ensureTeamAccount } from "@/lib/community";
import CommunityClient from "./CommunityClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Community",
  description: "Posts, edits, discussions and creator rewards on Miraveil.",
  alternates: { canonical: "/community" },
  openGraph: {
    title: "Community · Miraveil",
    description: "Posts, edits, discussions and creator rewards on Miraveil.",
    type: "website",
    siteName: "Miraveil",
    url: "/community",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "Miraveil community" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Community · Miraveil",
    description: "Posts, edits, discussions and creator rewards on Miraveil.",
    images: ["/opengraph-image"],
  },
};

export default async function CommunityPage({
  searchParams,
}: {
  searchParams: Promise<{ post?: string; tag?: string }>;
}) {
  const params = await searchParams;
  await ensureTeamAccount();
  const user = await getSessionUser();
  return (
    <CommunityClient
      viewer={user ? publicUser(user) : null}
      focusPost={typeof params.post === "string" ? params.post.slice(0, 40) : null}
      initialTag={typeof params.tag === "string" ? params.tag.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 24) : ""}
    />
  );
}
