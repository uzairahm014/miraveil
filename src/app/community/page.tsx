import type { Metadata } from "next";
import { getSessionUser, publicUser } from "@/lib/auth";
import { ensureTeamAccount } from "@/lib/community";
import CommunityClient from "./CommunityClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Community",
  description: "Posts, edits, discussions and creator rewards on Miraveil.",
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
