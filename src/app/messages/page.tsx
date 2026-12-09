import type { Metadata } from "next";
import Link from "next/link";
import { MessageSquare } from "lucide-react";
import { getSessionUser, publicUser } from "@/lib/auth";
import MessagesClient from "./MessagesClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Messages",
  description: "Private conversations on Miraveil.",
};

export default async function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ to?: string; thread?: string }>;
}) {
  const params = await searchParams;
  const viewer = await getSessionUser();
  if (!viewer) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-20 text-center">
        <span className="grid h-14 w-14 place-items-center rounded-full bg-white/[0.05]">
          <MessageSquare size={22} />
        </span>
        <h1 className="display text-2xl">Messages are private</h1>
        <p className="text-[0.84rem] leading-relaxed text-[#8b8b9e]">
          Sign in to open a direct message or a group chat. Messages are stored on the server and only members can read them.
        </p>
        <div className="flex gap-2">
          <Link href="/login" className="btn btn-primary btn-sm">
            Sign in
          </Link>
          <Link href="/signup" className="btn btn-sm">
            Create an account
          </Link>
        </div>
      </div>
    );
  }
  return (
    <MessagesClient
      viewer={publicUser(viewer)}
      initialThread={typeof params.thread === "string" ? params.thread.slice(0, 40) : null}
      initialTo={typeof params.to === "string" ? params.to.replace(/[^a-zA-Z0-9_]/g, "").slice(0, 20) : null}
    />
  );
}
