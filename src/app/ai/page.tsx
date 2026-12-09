import type { Metadata } from "next";
import { getSessionUser } from "@/lib/auth";
import AiWorkspace from "./AiWorkspace";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "AI Studio",
  description: "Connect your own model, chat, generate images and run small AI tasks inside Miraveil.",
};

type Tab = "chat" | "image" | "connections" | "tasks";
const TABS: Tab[] = ["chat", "image", "connections", "tasks"];

export default async function AiPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const [user, params] = await Promise.all([getSessionUser(), searchParams]);
  const requested = (params.tab ?? "chat") as Tab;
  const initialTab = TABS.includes(requested) ? requested : "chat";

  return (
    <div className="pt-4">
      <AiWorkspace signedIn={Boolean(user)} initialTab={initialTab} />
    </div>
  );
}
