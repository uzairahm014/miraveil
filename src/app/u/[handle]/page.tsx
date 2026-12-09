import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSessionUser, publicUser } from "@/lib/auth";
import { getProfile } from "@/lib/community";
import ProfileView from "./ProfileView";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ handle: string }> }): Promise<Metadata> {
  const { handle } = await params;
  return { title: `@${handle}` };
}

export default async function ProfilePage({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  const safeHandle = handle.toLowerCase().replace(/[^a-z0-9_]/g, "");
  const viewer = await getSessionUser();
  const data = await getProfile(safeHandle, viewer?.id ?? "");
  if (!data) notFound();
  return <ProfileView data={data} viewer={viewer ? publicUser(viewer) : null} />;
}
