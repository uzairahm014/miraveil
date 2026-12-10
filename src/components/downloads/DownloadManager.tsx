"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Download,
  Film,
  Image as ImageIcon,
  Loader2,
  Music2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  X,
  XCircle,
} from "lucide-react";

export type DownloadItem = {
  id: string;
  group: string;
  title: string;
  detail: string;
  href: string;
  icon: "image" | "upload" | "sparkles" | "film" | "music";
};

const ICONS = { image: ImageIcon, upload: Upload, sparkles: Sparkles, film: Film, music: Music2 };

const DB_NAME = "miraveil-offline";
const STORE = "files";

type StoredFile = {
  id: string;
  title: string;
  mime: string;
  size: number;
  blob: Blob;
  createdAt: number;
};

type QueueState = "waiting" | "downloading" | "paused" | "done" | "failed" | "cancelled";

type QueueEntry = {
  id: string;
  title: string;
  state: QueueState;
  received: number;
  total: number;
  error?: string;
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Offline storage is not available."));
  });
}

async function saveOffline(record: StoredFile): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Could not save the file offline."));
  });
  db.close();
}

async function listOffline(): Promise<StoredFile[]> {
  const db = await openDb();
  const rows = await new Promise<StoredFile[]>((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const request = tx.objectStore(STORE).getAll();
    request.onsuccess = () => resolve(request.result as StoredFile[]);
    request.onerror = () => reject(request.error ?? new Error("Could not read offline files."));
  });
  db.close();
  return rows.sort((a, b) => b.createdAt - a.createdAt);
}

async function removeOffline(id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Could not remove the file."));
  });
  db.close();
}

function formatBytes(bytes: number): string {
  if (!bytes) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export default function DownloadManager({ items, signedIn }: { items: DownloadItem[]; signedIn: boolean }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [queue, setQueue] = useState<QueueEntry[]>([]);
  const [offline, setOffline] = useState<StoredFile[]>([]);
  const [zipStatus, setZipStatus] = useState<"idle" | "working" | "done" | "error">("idle");
  const [zipMessage, setZipMessage] = useState<string | null>(null);

  const controllers = useRef(new Map<string, AbortController>());
  const paused = useRef(new Set<string>());
  const cancelled = useRef(new Set<string>());
  const chunks = useRef(new Map<string, Uint8Array[]>());
  const totals = useRef(new Map<string, number>());
  const running = useRef(false);

  const groups = useMemo(() => {
    const map = new Map<string, DownloadItem[]>();
    for (const item of items) {
      const list = map.get(item.group) ?? [];
      list.push(item);
      map.set(item.group, list);
    }
    return [...map.entries()];
  }, [items]);

  useEffect(() => {
    void listOffline()
      .then(setOffline)
      .catch(() => setOffline([]));
  }, []);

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

  function updateEntry(id: string, patch: Partial<QueueEntry>) {
    setQueue((current) => current.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)));
  }

  async function refreshOffline() {
    try {
      setOffline(await listOffline());
    } catch {
      setOffline([]);
    }
  }

  async function downloadOne(item: DownloadItem) {
    const id = item.id;
    const already = chunks.current.get(id) ?? [];
    let received = already.reduce((sum, chunk) => sum + chunk.byteLength, 0);
    let got = received;
    const controller = new AbortController();
    controllers.current.set(id, controller);
    paused.current.delete(id);
    cancelled.current.delete(id);
    updateEntry(id, { state: "downloading", received, total: totals.current.get(id) ?? 0, error: undefined });

    try {
      // Always ask for a range. The 206 response carries the full size even
      // when the server or proxy removes Content-Length.
      const headers: Record<string, string> = { range: `bytes=${received}-` };
      const response = await fetch(`/api/downloads/file?id=${encodeURIComponent(id)}`, {
        headers,
        signal: controller.signal,
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error ?? `The server returned ${response.status}.`);
      }
      if (received > 0 && response.status === 200) {
        chunks.current.delete(id);
        received = 0;
      }
      const contentRange = response.headers.get("content-range");
      const total = contentRange
        ? Number(contentRange.split("/")[1])
        : received + Number(response.headers.get("content-length") ?? 0);
      if (Number.isFinite(total) && total > 0) totals.current.set(id, total);
      const reader = response.body?.getReader();
      if (!reader) throw new Error("This browser did not return a readable file stream.");

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;
        const list = chunks.current.get(id) ?? [];
        list.push(value);
        chunks.current.set(id, list);
        got += value.byteLength;
        updateEntry(id, { received: got, total: totals.current.get(id) ?? total });
      }

      if (paused.current.has(id)) {
        updateEntry(id, { state: "paused", received: got });
        return;
      }
      if (cancelled.current.has(id)) {
        updateEntry(id, { state: "cancelled", received: got });
        return;
      }
      const expected = totals.current.get(id) ?? total;
      if (expected > 0 && got !== expected) {
        throw new Error(`The file stopped at ${formatBytes(got)} of ${formatBytes(expected)}. It was not marked complete.`);
      }
      const blob = new Blob((chunks.current.get(id) ?? []) as unknown as BlobPart[], {
        type: response.headers.get("content-type") ?? "application/octet-stream",
      });
      if (!blob.size) throw new Error("The server returned an empty file.");
      await saveOffline({
        id,
        title: item.title,
        mime: blob.type,
        size: blob.size,
        blob,
        createdAt: Date.now(),
      });
      chunks.current.delete(id);
      totals.current.delete(id);
      updateEntry(id, { state: "done", received: blob.size, total: blob.size });
      await refreshOffline();
    } catch (caught) {
      if (paused.current.has(id)) {
        updateEntry(id, { state: "paused", received: got });
        return;
      }
      if (cancelled.current.has(id) || (caught as Error).name === "AbortError") {
        updateEntry(id, { state: cancelled.current.has(id) ? "cancelled" : "paused", received: got });
        return;
      }
      updateEntry(id, {
        state: "failed",
        received: got,
        error: caught instanceof Error ? caught.message : "The download failed.",
      });
    } finally {
      controllers.current.delete(id);
    }
  }

  async function startQueue() {
    if (!selected.size || running.current) return;
    const chosen = items.filter((item) => selected.has(item.id));
    setSelected(new Set());
    setQueue((current) => [
      ...current.filter((entry) => !chosen.some((item) => item.id === entry.id)),
      ...chosen.map((item) => ({ id: item.id, title: item.title, state: "waiting" as const, received: 0, total: 0 })),
    ]);
    running.current = true;
    for (const item of chosen) {
      if (cancelled.current.has(item.id)) continue;
      await downloadOne(item);
    }
    running.current = false;
  }

  function pause(id: string) {
    paused.current.add(id);
    controllers.current.get(id)?.abort();
    updateEntry(id, { state: "paused" });
  }

  function resume(id: string) {
    const item = items.find((entry) => entry.id === id);
    if (!item || controllers.current.has(id)) return;
    paused.current.delete(id);
    cancelled.current.delete(id);
    void downloadOne(item);
  }

  async function cancel(id: string) {
    cancelled.current.add(id);
    paused.current.delete(id);
    controllers.current.get(id)?.abort();
    chunks.current.delete(id);
    totals.current.delete(id);
    updateEntry(id, { state: "cancelled", received: 0, total: 0 });
    await removeOffline(id).catch(() => undefined);
    await refreshOffline();
  }

  function retry(id: string) {
    const item = items.find((entry) => entry.id === id);
    if (!item) return;
    chunks.current.delete(id);
    totals.current.delete(id);
    paused.current.delete(id);
    cancelled.current.delete(id);
    void downloadOne(item);
  }

  async function downloadZip() {
    if (!selected.size) return;
    setZipStatus("working");
    setZipMessage(null);
    const chosen = items.filter((item) => selected.has(item.id));
    try {
      const res = await fetch("/api/downloads/zip", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ids: chosen.map((item) => item.id) }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setZipStatus("error");
        setZipMessage(data.error ?? `The archive failed with status ${res.status}.`);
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
      setZipStatus("done");
      setZipMessage(`${chosen.length} ${chosen.length === 1 ? "file" : "files"} packed into one ZIP. The browser saved it.`);
    } catch {
      setZipStatus("error");
      setZipMessage("Network error while building the archive.");
    }
  }

  function playStored(record: StoredFile) {
    const url = URL.createObjectURL(record.blob);
    const opened = window.open(url, "_blank", "noopener,noreferrer");
    if (!opened) {
      const link = document.createElement("a");
      link.href = url;
      link.download = record.title;
      link.click();
    }
    setTimeout(() => URL.revokeObjectURL(url), 5 * 60_000);
  }

  async function deleteStored(id: string) {
    await removeOffline(id).catch(() => undefined);
    await refreshOffline();
  }

  const doneCount = queue.filter((entry) => entry.state === "done").length;
  const activeCount = queue.filter((entry) => entry.state === "downloading" || entry.state === "paused" || entry.state === "waiting").length;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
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

      <aside className="space-y-4 lg:sticky lg:top-24 lg:h-fit">
        <section className="panel p-4">
          <p className="eyebrow">Download queue</p>
          <div className="mt-2 flex items-end justify-between">
            <p className="display text-3xl">
              {selected.size}
              <span className="text-base text-[#61627a]"> / {items.length}</span>
            </p>
            <p className="text-[0.62rem] text-[#71728a]">
              {doneCount} saved · {activeCount} active
            </p>
          </div>
          <p className="mt-1 text-[0.68rem] leading-relaxed text-[#8b8b9e]">
            One file at a time. Progress is the bytes received. A paused file keeps its bytes and resumes from that point.
          </p>

          <button className="btn btn-primary mt-4 w-full" disabled={!selected.size} onClick={() => void startQueue()}>
            <Download size={14} /> Add {selected.size || ""} to queue
          </button>
          <button className="btn btn-sm mt-2 w-full" disabled={!selected.size || zipStatus === "working"} onClick={() => void downloadZip()}>
            {zipStatus === "working" ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
            {zipStatus === "working" ? "Building ZIP…" : "Download as one ZIP instead"}
          </button>

          {zipMessage && (
            <p className={`mt-3 flex items-start gap-2 text-[0.7rem] leading-relaxed ${zipStatus === "error" ? "text-[#fca5a5]" : "text-[#86efac]"}`}>
              {zipStatus === "error" ? <XCircle size={13} className="mt-0.5 shrink-0" /> : <Check size={13} className="mt-0.5 shrink-0" />}
              {zipMessage}
            </p>
          )}

          {queue.length > 0 && (
            <div className="mt-4 space-y-2">
              {queue.map((entry) => {
                const percent = entry.total > 0 ? Math.min(100, (entry.received / entry.total) * 100) : 0;
                const active = entry.state === "downloading";
                return (
                  <div key={entry.id} className="rounded-lg border border-white/[0.06] p-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="min-w-0 flex-1 truncate text-[0.68rem]">{entry.title}</p>
                      <div className="flex shrink-0 items-center gap-1">
                        {active && (
                          <button className="chip !p-1" title="Pause" onClick={() => pause(entry.id)}>
                            <Pause size={11} />
                          </button>
                        )}
                        {entry.state === "paused" && (
                          <button className="chip !p-1" title="Resume" onClick={() => resume(entry.id)}>
                            <Play size={11} />
                          </button>
                        )}
                        {(entry.state === "failed" || entry.state === "cancelled") && (
                          <button className="chip !p-1" title="Retry" onClick={() => retry(entry.id)}>
                            <RotateCcw size={11} />
                          </button>
                        )}
                        {(entry.state === "downloading" || entry.state === "waiting" || entry.state === "paused") && (
                          <button className="chip !p-1" title="Cancel" onClick={() => void cancel(entry.id)}>
                            <X size={11} />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full transition-[width] duration-200"
                        style={{
                          width: `${entry.state === "done" ? 100 : Math.max(2, percent)}%`,
                          background: entry.state === "failed" ? "#f87171" : entry.state === "paused" ? "#fbbf24" : "var(--t-accent-2)",
                        }}
                      />
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[0.58rem] text-[#71728a]">
                      <span className={entry.state === "failed" ? "text-[#fca5a5]" : entry.state === "done" ? "text-[#86efac]" : ""}>
                        {entry.state === "done"
                          ? `saved · ${formatBytes(entry.received)}`
                          : entry.state === "failed"
                            ? entry.error ?? "failed"
                            : `${formatBytes(entry.received)}${entry.total ? ` / ${formatBytes(entry.total)}` : ""} · ${entry.state}`}
                      </span>
                      <span>{Math.round(percent)}%</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="panel p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="eyebrow">Offline files</p>
            <span className="chip">{offline.length}</span>
          </div>
          <p className="mt-1 text-[0.62rem] leading-relaxed text-[#71728a]">
            Saved in this browser. They play without the network until you delete them.
          </p>
          <div className="mt-3 space-y-1.5">
            {offline.length === 0 && <p className="text-[0.68rem] text-[#61627a]">No finished files yet.</p>}
            {offline.map((record) => (
              <div key={record.id} className="flex items-center gap-2 rounded-lg border border-white/[0.06] px-2 py-1.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[0.68rem]">{record.title}</span>
                  <span className="block text-[0.56rem] text-[#71728a]">{formatBytes(record.size)}</span>
                </span>
                <button className="chip !p-1" title="Play offline" onClick={() => playStored(record)}>
                  <Play size={11} />
                </button>
                <button className="chip !p-1" title="Delete" onClick={() => void deleteStored(record.id)}>
                  <Trash2 size={11} />
                </button>
              </div>
            ))}
          </div>
          <p className="mt-3 border-t border-white/[0.07] pt-3 text-[0.6rem] leading-relaxed text-[#61627a]">
            Only Miraveil originals, your uploads and your generated images are queued. Third-party and anime files are
            never proxied. Episodes, seasons and films download in the licensed provider&apos;s app.
          </p>
        </section>
      </aside>
    </div>
  );
}
