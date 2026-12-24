"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, CloudDownload, Database, HardDrive, MonitorPlay, Trash2 } from "lucide-react";
import manifest from "@/data/worlds-resources.json";

type ResourceFile = { url: string; bytes: number };
type ResourceGroup = { id: string; label: string; note: string; files: ResourceFile[] };

const GROUPS = manifest.groups as ResourceGroup[];
const CACHE_NAME = manifest.cacheName;
const GB = manifest.gbThreshold;
const RECORD_KEY = "miraveil.worlds.resources.v1";

function mb(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 MB";
  return `${(bytes / 1048576).toFixed(1)} MB`;
}

function readRecord(): Record<string, number> {
  try {
    const raw = localStorage.getItem(RECORD_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: Record<string, number> = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof value === "number" && Number.isFinite(value) && value >= 0) out[key] = value;
    }
    return out;
  } catch {
    return {};
  }
}

function writeRecord(record: Record<string, number>) {
  try {
    localStorage.setItem(RECORD_KEY, JSON.stringify(record));
  } catch {
    /* storage can be blocked or full; downloads still work in this tab */
  }
}

/**
 * Real game-resource manager. "Download" fetches the actual public files into
 * the browser Cache Storage, so a district can start without fetching them
 * again. The size figures come from the files themselves and from
 * navigator.storage.estimate().
 */
export default function WorldResources() {
  const [cachedBytes, setCachedBytes] = useState(0);
  const [estimate, setEstimate] = useState<{ usage: number; quota: number } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ group: string; done: number; total: number } | null>(null);
  const [status, setStatus] = useState("");
  const [supported, setSupported] = useState(true);
  const [downloaded, setDownloaded] = useState<Record<string, boolean>>({});
  const mounted = useRef(true);

  const refreshEstimate = useCallback(async () => {
    try {
      const est = await navigator.storage?.estimate?.();
      if (est && mounted.current) {
        setEstimate({ usage: est.usage ?? 0, quota: est.quota ?? 0 });
      }
    } catch {
      /* estimate is optional */
    }
  }, []);

  const refreshCached = useCallback(async () => {
    const record = readRecord();
    setCachedBytes(Object.values(record).reduce((sum, value) => sum + value, 0));
    const flags: Record<string, boolean> = {};
    if (typeof caches !== "undefined") {
      try {
        // caches.open() would create an empty cache again after a clear.
        if (await caches.has(CACHE_NAME)) {
          const cache = await caches.open(CACHE_NAME);
          for (const group of GROUPS) {
            const have = await Promise.all(group.files.map((file) => cache.match(file.url).then(Boolean)));
            flags[group.id] = have.length > 0 && have.every(Boolean);
          }
        }
      } catch {
        /* cache listing can fail in private mode */
      }
    }
    if (mounted.current) setDownloaded(flags);
  }, []);

  useEffect(() => {
    mounted.current = true;
    setSupported(typeof caches !== "undefined" && typeof fetch !== "undefined");
    void refreshCached();
    void refreshEstimate();
    return () => {
      mounted.current = false;
    };
  }, [refreshCached, refreshEstimate]);

  const downloadGroup = async (group: ResourceGroup) => {
    if (busy) return;
    if (typeof caches === "undefined") {
      setStatus("This browser does not support Cache Storage, so packs cannot be saved here. You can still play online.");
      return;
    }
    setBusy(group.id);
    setStatus("");
    const total = group.files.reduce((sum, file) => sum + file.bytes, 0);
    setProgress({ group: group.id, done: 0, total });
    try {
      const cache = await caches.open(CACHE_NAME);
      const record = readRecord();
      let done = 0;
      for (const file of group.files) {
        const existing = await cache.match(file.url);
        if (!existing) {
          const res = await fetch(file.url, { cache: "no-store" });
          if (!res.ok) throw new Error(`${file.url} answered ${res.status}`);
          const blob = await res.blob();
          await cache.put(file.url, new Response(blob, { headers: { "content-type": res.headers.get("content-type") || "application/octet-stream" } }));
          record[file.url] = blob.size;
        } else {
          record[file.url] = file.bytes;
        }
        done += file.bytes;
        if (mounted.current) setProgress({ group: group.id, done: Math.min(done, total), total });
      }
      writeRecord(record);
      await refreshCached();
      await refreshEstimate();
      if (mounted.current) setStatus(`${group.label} saved in this browser's cache · ${mb(total)}.`);
    } catch (error) {
      if (mounted.current) setStatus(`Download failed: ${error instanceof Error ? error.message : "unknown error"}. Check your connection and try again.`);
    } finally {
      if (mounted.current) {
        setBusy(null);
        setProgress(null);
      }
    }
  };

  const clearDownloads = async () => {
    if (busy) return;
    setBusy("clear");
    try {
      if (typeof caches !== "undefined") await caches.delete(CACHE_NAME);
      writeRecord({});
      await refreshCached();
      await refreshEstimate();
      if (mounted.current) setStatus("Downloaded world resources removed from this browser.");
    } catch {
      if (mounted.current) setStatus("Could not clear the cache on this browser.");
    } finally {
      if (mounted.current) setBusy(null);
    }
  };

  const used = Math.max(cachedBytes, estimate?.usage ?? 0);
  const bigData = cachedBytes >= GB || (estimate?.usage ?? 0) >= GB;

  return (
    <section id="resources" className="mx-auto max-w-[1560px] pt-12" aria-labelledby="worlds-resources-title">
      <div className="rounded-3xl border border-white/[0.08] bg-[linear-gradient(155deg,rgba(56,189,248,0.1),rgba(9,9,20,0.65)_45%,rgba(167,139,250,0.1))] p-6 sm:p-8" data-testid="worlds-resources">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-cyan-300/30 bg-cyan-400/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-cyan-200">
              <Database className="h-3.5 w-3.5" /> Game resources
            </div>
            <h2 id="worlds-resources-title" className="mt-3 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              Download a pack. Keep a copy on this device.
            </h2>
            <p className="mt-2 text-[13px] leading-relaxed text-zinc-400">
              The browser loads each district live from the site when you enter it. Download a pack here to store a copy of
              its files in this browser&apos;s cache, or remove it any time. The copy does not launch a district offline yet.
              Sizes below are the real file sizes.
            </p>
          </div>
          <div className="grid gap-2 text-xs text-zinc-300">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5" data-testid="worlds-resource-used">
              <HardDrive className="h-3.5 w-3.5 text-cyan-300" /> Downloaded world resources: <b className="text-white">{mb(cachedBytes)}</b>
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5">
              <Database className="h-3.5 w-3.5 text-violet-300" /> Browser storage used: <b className="text-white">{mb(estimate?.usage ?? 0)}</b>
              {estimate && estimate.quota > 0 ? <span className="text-zinc-500">of {mb(estimate.quota)}</span> : null}
            </span>
          </div>
        </div>

        <div className="mt-5 flex items-start gap-3 rounded-2xl border border-violet-300/25 bg-violet-400/[0.08] p-4 text-[13px] leading-relaxed text-violet-100" data-testid="worlds-desktop-note">
          <MonitorPlay className="mt-0.5 h-5 w-5 flex-none text-violet-200" />
          <p>
            <b>For more control across the website and to launch the full game, play in the Miraveil desktop app.</b>{" "}
            <Link href="/download" className="font-bold text-cyan-200 underline underline-offset-2 hover:text-cyan-100">
              Get the desktop app
            </Link>
            . As Miraveil Worlds grows into a large game, the browser tab carries more data; the desktop app is the
            recommended way to play the whole thing. Keep an eye on the storage figure above.
          </p>
        </div>

        {bigData && (
          <div className="mt-3 flex items-start gap-3 rounded-2xl border border-amber-300/35 bg-amber-400/[0.1] p-4 text-[13px] leading-relaxed text-amber-100" data-testid="worlds-gb-notice" role="status">
            <CloudDownload className="mt-0.5 h-5 w-5 flex-none text-amber-200" />
            <p>
              <b>Browser storage on this device has reached 1 GB.</b> Download resources from the cloud for the game only:
              pick one pack below for the district you are playing, remove the packs you are not using, or move to the
              Miraveil desktop app so the browser keeps less data. This figure covers all Miraveil data in this browser,
              not only game packs.
            </p>
          </div>
        )}

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {GROUPS.map((group) => {
            const bytes = group.files.reduce((sum, file) => sum + file.bytes, 0);
            const active = busy === group.id;
            const pct = progress && progress.group === group.id && progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;
            return (
              <div key={group.id} className="rounded-2xl border border-white/[0.08] bg-black/25 p-4" data-testid={`worlds-pack-${group.id}`}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-extrabold text-white">{group.label}</h3>
                    <p className="mt-1 text-[12px] leading-relaxed text-zinc-400">{group.note}</p>
                  </div>
                  <span className="flex-none rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-bold text-cyan-200">{mb(bytes)}</span>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    className="inline-flex items-center gap-2 rounded-lg bg-white px-3.5 py-2 text-xs font-extrabold text-[#07060f] transition hover:bg-cyan-200 disabled:cursor-not-allowed disabled:opacity-50"
                    data-testid={`worlds-download-${group.id}`}
                    disabled={Boolean(busy) || !supported}
                    onClick={() => void downloadGroup(group)}
                  >
                    {downloaded[group.id] ? <Check className="h-3.5 w-3.5" /> : <CloudDownload className="h-3.5 w-3.5" />}
                    {active ? `Downloading… ${pct}%` : downloaded[group.id] ? "Downloaded · refresh" : "Download pack"}
                  </button>
                  {downloaded[group.id] && <span className="text-[11px] font-semibold text-emerald-300">Saved in browser cache</span>}
                </div>
                {active && progress && progress.group === group.id && (
                  <div className="mt-3">
                    <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                      <div className="h-full rounded-full bg-gradient-to-r from-cyan-300 to-violet-400 transition-all" style={{ width: `${Math.max(3, pct)}%` }} />
                    </div>
                    <p className="mt-1 text-[11px] text-zinc-400" data-testid="worlds-resource-progress">
                      {mb(progress.done)} of {mb(progress.total)} · {group.files.length} files
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/[0.04] px-3.5 py-2 text-xs font-bold text-zinc-200 transition hover:border-rose-300/50 hover:text-rose-200 disabled:opacity-50"
            data-testid="worlds-resources-clear"
            disabled={Boolean(busy) || cachedBytes <= 0}
            onClick={() => void clearDownloads()}
          >
            <Trash2 className="h-3.5 w-3.5" /> Remove downloads
          </button>
          <span className="text-[12px] text-zinc-300" role="status" data-testid="worlds-resource-status">
            {status || (supported ? "No pack downloaded yet." : "Offline packs need a browser with Cache Storage and a secure connection.")}
          </span>
        </div>
      </div>
    </section>
  );
}
