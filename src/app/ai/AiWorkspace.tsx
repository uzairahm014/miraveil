"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Bot, Image as ImageIcon, ListChecks, Plug, ShieldCheck, Sparkles } from "lucide-react";
import { jsonFetch } from "./client-data";
import type { Connection } from "./types";
import ChatPanel from "./ChatPanel";
import ConnectionsPanel from "./ConnectionsPanel";
import ImageStudio from "./ImageStudio";
import TasksPanel from "./TasksPanel";

type Tab = "chat" | "image" | "connections" | "tasks";

const TABS: { id: Tab; label: string; icon: typeof Bot }[] = [
  { id: "chat", label: "Chat", icon: Bot },
  { id: "image", label: "Image studio", icon: ImageIcon },
  { id: "connections", label: "Connections", icon: Plug },
  { id: "tasks", label: "Tasks & agents", icon: ListChecks },
];

export default function AiWorkspace({
  signedIn,
  initialTab,
}: {
  signedIn: boolean;
  initialTab: Tab;
}) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!signedIn) {
      setLoading(false);
      return;
    }
    try {
      const data = await jsonFetch<{ connections: Connection[]; activeId: string | null }>("/api/ai/connections");
      setConnections(data.connections);
      setActiveId(data.activeId);
    } catch {
      setConnections([]);
    } finally {
      setLoading(false);
    }
  }, [signedIn]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const active = connections.find((connection) => connection.id === activeId) ?? connections[0] ?? null;

  return (
    <div className="mx-auto max-w-6xl pb-4">
      <header className="relative overflow-hidden rounded-3xl border border-white/[0.07] px-5 py-8 sm:px-8 sm:py-10">
        <div
          className="pointer-events-none absolute inset-0 -z-10 opacity-70"
          style={{
            background:
              "radial-gradient(700px 260px at 12% 0%, color-mix(in srgb, var(--t-accent) 24%, transparent), transparent 70%), radial-gradient(600px 260px at 90% 10%, color-mix(in srgb, var(--t-accent-2) 16%, transparent), transparent 70%)",
          }}
        />
        <p className="eyebrow">AI Studio</p>
        <h1 className="display mt-3 text-4xl sm:text-5xl">
          The night shift, <span className="serif text-gradient">augmented.</span>
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#9a9ab0]">
          Bring your own model. Chat, plan, generate art and meet your companion. Miraveil proxies your endpoint from
          the server, so a local Ollama install works from this page.
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <span className={`chip ${active ? "chip-accent" : ""}`}>
            <span
              className="inline-block h-1.5 w-1.5 rounded-full"
              style={{ background: active ? "var(--t-accent-2)" : "#6d6d80" }}
            />
            {loading ? "Checking models…" : active ? `${active.label} · ${active.model}` : "No model connected"}
          </span>
          <span className="chip">
            <ShieldCheck size={12} /> Keys encrypted server-side
          </span>
          <span className="chip chip-accent">
            <Sparkles size={12} /> Free during beta · 120 images/day
          </span>
        </div>
      </header>

      {!signedIn && (
        <div className="panel mt-4 flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm text-white">Sign in to connect a model and save conversations.</p>
            <p className="mt-1 text-xs text-[#8b8b9e]">The pages are readable as a guest. Models, history and images need an account.</p>
          </div>
          <div className="flex gap-2">
            <Link href="/login" className="btn btn-sm">
              Sign in
            </Link>
            <Link href="/signup" className="btn btn-primary btn-sm">
              Create account
            </Link>
          </div>
        </div>
      )}

      <nav className="no-scrollbar mt-6 flex gap-1 overflow-x-auto border-b border-white/[0.07] pb-px" aria-label="AI sections">
        {TABS.map((item) => {
          const Icon = item.icon;
          const selected = tab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              className="relative flex items-center gap-2 whitespace-nowrap px-3.5 py-2.5 text-[0.8rem] transition-colors"
              style={{ color: selected ? "white" : "#8b8b9e" }}
              aria-current={selected ? "page" : undefined}
            >
              <Icon size={15} />
              {item.label}
              {selected && (
                <span
                  className="absolute inset-x-2 -bottom-px h-[2px] rounded-full"
                  style={{ background: "linear-gradient(90deg, var(--t-accent), var(--t-accent-2))" }}
                />
              )}
            </button>
          );
        })}
      </nav>

      <div className="mt-5">
        {tab === "chat" && (
          <ChatPanel
            signedIn={signedIn}
            connections={connections}
            activeId={active?.id ?? null}
            onGoConnections={() => setTab("connections")}
          />
        )}
        {tab === "image" && <ImageStudio signedIn={signedIn} />}
        {tab === "connections" && (
          <ConnectionsPanel signedIn={signedIn} connections={connections} activeId={active?.id ?? null} onChanged={refresh} />
        )}
        {tab === "tasks" && (
          <TasksPanel signedIn={signedIn} connections={connections} activeId={active?.id ?? null} onGoConnections={() => setTab("connections")} />
        )}
      </div>

      <p className="mt-8 text-center text-[0.68rem] leading-relaxed text-[#5f6074]">
        Miraveil does not run a model for you and does not mark paid APIs as free. Web browsing, file writes and computer
        control are not available from this page. Safe mode is always on for images.
      </p>
    </div>
  );
}
