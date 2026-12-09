"use client";

import { useMemo, useState } from "react";
import { Check, Download, Film, Image as ImageIcon, Loader2, Music2, Sparkles, Upload, XCircle } from "lucide-react";

export type DownloadItem = {
  id: string;
  group: string;
  title: string;
  detail: string;
  href: string;
  icon: "image" | "upload" | "sparkles" | "film" | "music";
};

const ICONS = { image: ImageIcon, upload: Upload, sparkles: Sparkles, film: Film, music: Music2 };

export default function DownloadManager({ items, signedIn }: { items: DownloadItem[]; signedIn: boolean }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [status, setStatus] = useState<"idle" | "working" | "done" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);
  const [queue, setQueue] = useState<{ id: string; title: string; state: "waiting" | "done" | "failed" }[]>([]);

  const groups = useMemo(() => {
    const map = new Map<string, DownloadItem[]>();
    for (const item of items) {
      const list = map.get(item.group) ?? [];
      list.push(item);
      map.set(item.group, list);
    }
    return [...map.entries()];
  }, [items]);

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function selectGroup(groupItems: DownloadItem[]) {
    setSelected((current) => {
      const next = new Set(current);
      const allSelected = groupItems.every((item) => next.has(item.id));
      for (const item of groupItems) {
        if (allSelected) next.delete(item.id);
        else next.add(item.id);
      }
      return next;
    });
  }

  async function download() {
    if (!selected.size) return;
    setStatus("working");
    setMessage(null);
    const chosen = items.filter((item) => selected.has(item.id));
    setQueue(chosen.map((item) => ({ id: item.id, title: item.title, state: "waiting" })));
    const controller = new AbortController();
    try {
      const res = await fetch("/api/downloads/zip", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ids: chosen.map((item) => item.id) }),
        signal: controller.signal,
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setStatus("error");
        setMessage(data.error ?? `The archive failed with status ${res.status}.`);
        setQueue((current) => current.map((entry) => ({ ...entry, state: "failed" })));
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `miraveil-${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setQueue((current) => current.map((entry) => ({ ...entry, state: "done" })));
      setStatus("done");
      setMessage(`${chosen.length} ${chosen.length === 1 ? "file" : "files"} packed into one ZIP. The browser saved it.`);
      setSelected(new Set());
    } catch (error) {
      if ((error as Error).name === "AbortError") {
        setStatus("idle");
        setMessage("Download cancelled.");
        return;
      }
      setStatus("error");
      setMessage("Network error while building the archive.");
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-4">
        {items.length === 0 && (
          <div className="panel p-6 text-center text-[0.8rem] text-[#8b8b9e]">
            No permitted files are available yet. {signedIn ? "Upload a wallpaper or generate an image." : "Sign in to see your uploads."}
          </div>
        )}

        {groups.map(([group, groupItems]) => (
          <section key={group} className="panel overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-white/[0.07] px-4 py-3">
              <div>
                <p className="text-[0.8rem] font-medium">{group}</p>
                <p className="text-[0.62rem] text-[#71728a]">{groupItems.length} items</p>
              </div>
              <button className="btn btn-sm" onClick={() => selectGroup(groupItems)}>
                {groupItems.every((item) => selected.has(item.id)) ? "Clear" : "Select all"}
              </button>
            </div>
            <div className="divide-y divide-white/[0.05]">
              {groupItems.map((item) => {
                const Icon = ICONS[item.icon];
                const active = selected.has(item.id);
                return (
                  <label key={item.id} className="flex cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-white/[0.03]">
                    <span
                      className="grid h-5 w-5 shrink-0 place-items-center rounded border"
                      style={{
                        borderColor: active ? "var(--t-accent)" : "rgba(255,255,255,0.16)",
                        background: active ? "var(--t-accent)" : "transparent",
                      }}
                    >
                      {active && <Check size={12} color="#07070c" />}
                    </span>
                    <input type="checkbox" className="sr-only" checked={active} onChange={() => toggle(item.id)} />
                    <Icon size={14} className="shrink-0 text-[#8b8b9e]" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[0.78rem]">{item.title}</span>
                      <span className="block truncate text-[0.62rem] text-[#71728a]">{item.detail}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      <aside className="panel h-fit p-4 lg:sticky lg:top-24">
        <p className="eyebrow">Download queue</p>
        <p className="display mt-2 text-3xl">{selected.size}<span className="text-base text-[#61627a]"> / {items.length}</span></p>
        <p className="mt-1 text-[0.68rem] leading-relaxed text-[#8b8b9e]">
          One server-built ZIP. No watermark. No hidden paywall.
        </p>

        <button className="btn btn-primary mt-4 w-full" disabled={!selected.size || status === "working"} onClick={download}>
          {status === "working" ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
          {status === "working" ? "Building ZIP…" : "Download selected"}
        </button>

        {message && (
          <p className={`mt-3 flex items-start gap-2 text-[0.7rem] leading-relaxed ${status === "error" ? "text-[#fca5a5]" : "text-[#86efac]"}`}>
            {status === "error" ? <XCircle size={13} className="mt-0.5 shrink-0" /> : <Check size={13} className="mt-0.5 shrink-0" />}
            {message}
          </p>
        )}

        {queue.length > 0 && (
          <div className="mt-3 max-h-48 space-y-1 overflow-y-auto">
            {queue.map((entry) => (
              <div key={entry.id} className="flex items-center justify-between gap-2 text-[0.65rem]">
                <span className="truncate text-[#a6a6b8]">{entry.title}</span>
                <span className={entry.state === "done" ? "text-[#86efac]" : entry.state === "failed" ? "text-[#fca5a5]" : "text-[#61627a]"}>
                  {entry.state}
                </span>
              </div>
            ))}
          </div>
        )}

        <p className="mt-4 border-t border-white/[0.07] pt-3 text-[0.62rem] leading-relaxed text-[#61627a]">
          Third-party wallpapers are not included. Use their source page. Anime and manga are never included.
        </p>
      </aside>
    </div>
  );
}
