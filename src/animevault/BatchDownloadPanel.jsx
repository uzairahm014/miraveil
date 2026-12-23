"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FolderOpen,
  Loader2,
  RotateCcw,
  Square,
  X,
} from "lucide-react";
import { downloadEpisode, isHandheld, pickDownloadDirectory } from "./downloadEpisode";

const MAX_BATCH = 25;

const BATCH_CSS = `
  .bd-overlay { position: fixed; inset: 0; z-index: 260; display: grid; place-items: center; padding: 16px; background: rgba(3, 4, 10, .78); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); }
  .bd-panel { width: min(600px, 100%); max-height: min(86vh, 760px); display: flex; flex-direction: column; border-radius: 24px; border: 1px solid rgba(255,255,255,.12); background: linear-gradient(160deg, #17182a, #0a0b14); box-shadow: 0 40px 120px rgba(0,0,0,.7); color: #f1f1f8; font-family: var(--font-body, Inter, sans-serif); overflow: hidden; }
  .bd-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; padding: 18px 20px 14px; border-bottom: 1px solid rgba(255,255,255,.08); }
  .bd-title { margin: 0; font-family: var(--font-display, Sora, sans-serif); font-size: 1.02rem; font-weight: 600; letter-spacing: -0.01em; }
  .bd-sub { margin: 4px 0 0; font-size: .72rem; line-height: 1.5; color: #a9aac2; }
  .bd-close { display: grid; place-items: center; width: 34px; height: 34px; flex: 0 0 auto; border-radius: 10px; border: 1px solid rgba(255,255,255,.1); background: rgba(255,255,255,.04); color: #c9c9dc; cursor: pointer; }
  .bd-close:hover { color: #fff; background: rgba(255,255,255,.09); }
  .bd-body { padding: 16px 20px; overflow-y: auto; }
  .bd-range { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 10px; }
  .bd-field { display: flex; flex-direction: column; gap: 5px; font-size: .64rem; letter-spacing: .1em; text-transform: uppercase; color: #9a9cb6; font-family: var(--font-display, Sora, sans-serif); }
  .bd-field input { width: 92px; height: 40px; padding: 0 10px; border-radius: 12px; border: 1px solid rgba(255,255,255,.12); background: rgba(4,5,11,.65); color: #fff; font-size: .86rem; outline: none; }
  .bd-field input:focus { border-color: var(--theme-accent, #8b5cf6); box-shadow: 0 0 0 3px color-mix(in srgb, var(--theme-accent, #8b5cf6) 20%, transparent); }
  .bd-quick { display: flex; flex-wrap: wrap; gap: 6px; margin-left: auto; }
  .bd-chip { padding: 7px 11px; border-radius: 999px; border: 1px solid rgba(255,255,255,.12); background: rgba(255,255,255,.04); color: #d5d5e6; font-size: .68rem; cursor: pointer; }
  .bd-chip:hover { color: #fff; border-color: color-mix(in srgb, var(--theme-accent, #8b5cf6) 55%, transparent); }
  .bd-note { display: flex; align-items: flex-start; gap: 8px; margin-top: 12px; padding: 10px 12px; border-radius: 12px; border: 1px solid rgba(255,255,255,.08); background: rgba(255,255,255,.03); font-size: .68rem; line-height: 1.55; color: #a9aac2; }
  .bd-note svg { flex: 0 0 auto; margin-top: 1px; color: var(--theme-accent-2, #22d3ee); }
  .bd-error { margin-top: 10px; padding: 9px 12px; border-radius: 12px; border: 1px solid rgba(248,113,113,.3); background: rgba(248,113,113,.1); color: #fca5a5; font-size: .72rem; }
  .bd-list { display: flex; flex-direction: column; gap: 8px; margin-top: 14px; }
  .bd-item { padding: 10px 12px; border-radius: 14px; border: 1px solid rgba(255,255,255,.08); background: rgba(255,255,255,.03); }
  .bd-item-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: .74rem; }
  .bd-item-name { font-weight: 600; color: #f1f1f8; }
  .bd-status { display: inline-flex; align-items: center; gap: 5px; font-size: .64rem; color: #a9aac2; white-space: nowrap; }
  .bd-status[data-state="done"] { color: #6ee7b7; }
  .bd-status[data-state="error"] { color: #fca5a5; }
  .bd-status[data-state="downloading"], .bd-status[data-state="converting"], .bd-status[data-state="resolving"] { color: var(--theme-accent-2, #22d3ee); }
  .bd-item-msg { margin: 4px 0 0; font-size: .64rem; color: #8d8fa8; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .bd-bar { height: 4px; margin-top: 7px; border-radius: 999px; background: rgba(255,255,255,.09); overflow: hidden; }
  .bd-bar > i { display: block; height: 100%; border-radius: 999px; background: linear-gradient(90deg, var(--theme-accent, #8b5cf6), var(--theme-accent-2, #22d3ee)); transition: width .2s ease; }
  .bd-foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 14px 20px 18px; border-top: 1px solid rgba(255,255,255,.08); }
  .bd-summary { font-size: .7rem; color: #a9aac2; }
  .bd-actions { display: flex; gap: 8px; margin-left: auto; }
  .bd-btn { display: inline-flex; align-items: center; gap: 7px; height: 40px; padding: 0 16px; border-radius: 999px; border: 1px solid rgba(255,255,255,.14); background: rgba(255,255,255,.05); color: #f1f1f8; font-size: .76rem; font-weight: 600; cursor: pointer; }
  .bd-btn:hover { background: rgba(255,255,255,.1); }
  .bd-btn-primary { border-color: transparent; background: linear-gradient(120deg, var(--theme-accent, #8b5cf6), var(--theme-accent-2, #22d3ee)); color: #06060c; box-shadow: 0 12px 28px color-mix(in srgb, var(--theme-accent, #8b5cf6) 28%, transparent); }
  .bd-btn-primary:hover { filter: brightness(1.06); background: linear-gradient(120deg, var(--theme-accent, #8b5cf6), var(--theme-accent-2, #22d3ee)); }
  .bd-btn-stop { border-color: rgba(248,113,113,.4); color: #fecaca; }
  .bd-btn:disabled { opacity: .5; cursor: not-allowed; }
`;

function statusLabel(status) {
  switch (status) {
    case "waiting":
      return "Waiting";
    case "resolving":
      return "Finding source";
    case "downloading":
      return "Downloading";
    case "converting":
      return "Building MP4";
    case "saving":
      return "Saving";
    case "done":
      return "Saved";
    case "error":
      return "Failed";
    case "canceled":
      return "Canceled";
    default:
      return "Waiting";
  }
}

export default function BatchDownloadPanel({
  open,
  onClose,
  title,
  totalEps,
  currentEp,
  isDub,
  resolveTarget,
}) {
  const [from, setFrom] = useState(currentEp || 1);
  const [to, setTo] = useState(Math.min((currentEp || 1) + 2, totalEps || 1));
  const [items, setItems] = useState([]);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [summary, setSummary] = useState("");
  const [folderName, setFolderName] = useState("");
  const [failedEps, setFailedEps] = useState([]);
  const abortRef = useRef(null);
  const aliveRef = useRef(true);
  const dirRef = useRef(null);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    setFrom(currentEp || 1);
    setTo(Math.min((currentEp || 1) + 2, totalEps || 1));
    setItems([]);
    setError("");
    setSummary("");
    setFolderName("");
    setFailedEps([]);
    dirRef.current = null;
    setRunning(false);
  }, [open, currentEp, totalEps]);

  if (!open) return null;

  const handheld = isHandheld();
  const canPickFolder = typeof window !== "undefined" && typeof window.showDirectoryPicker === "function" && !handheld;
  const count = Number(to) - Number(from) + 1;

  function updateItem(ep, patch) {
    if (!aliveRef.current) return;
    setItems((prev) => prev.map((item) => (item.ep === ep ? { ...item, ...patch } : item)));
  }

  function applyQuick(n) {
    const start = Math.max(1, Math.min(totalEps, Number(currentEp) || 1));
    setFrom(start);
    setTo(Math.min(totalEps, start + n - 1));
  }

  async function runQueue(eps, controller, directoryHandle) {
    const safeTitle = (title || "anime").replace(/[^\w\d -]+/g, "").trim().replace(/\s+/g, " ") || "anime";
    let saved = 0;
    let failed = 0;
    let canceled = false;
    const failedList = [];

    for (const ep of eps) {
      if (controller.signal.aborted) {
        canceled = true;
        updateItem(ep, { status: "canceled", message: "Stopped." });
        continue;
      }
      updateItem(ep, { status: "resolving", percent: 0, message: "Starting…" });
      const target = resolveTarget(ep);
      const fileName = `${safeTitle} - EP${ep} - ${isDub ? "DUB" : "SUB"}.mp4`;
      try {
        await downloadEpisode({
          anilistId: target.anilistId,
          episode: target.localEp,
          audio: isDub ? "dub" : "sub",
          fileName,
          signal: controller.signal,
          directoryHandle,
          onProgress: (p) =>
            updateItem(ep, {
              status: p.status || "downloading",
              percent: p.percent || 0,
              message: p.message || "",
            }),
        });
        saved += 1;
        updateItem(ep, { status: "done", percent: 100, message: "Saved." });
      } catch (caught) {
        if (caught?.name === "AbortError" || controller.signal.aborted) {
          canceled = true;
          updateItem(ep, { status: "canceled", percent: 0, message: "Stopped." });
          break;
        }
        failed += 1;
        failedList.push(ep);
        updateItem(ep, {
          status: "error",
          percent: 0,
          message: caught?.message || "Download failed.",
        });
      }
    }

    if (aliveRef.current) {
      setRunning(false);
      abortRef.current = null;
      setFailedEps(failedList);
      const parts = [`${saved} saved`];
      if (failed) parts.push(`${failed} failed`);
      if (canceled) parts.push("stopped early");
      setSummary(parts.join(" · "));
    }
  }

  async function start() {
    setError("");
    setSummary("");
    const startEp = Math.floor(Number(from));
    const endEp = Math.floor(Number(to));
    if (!Number.isFinite(startEp) || !Number.isFinite(endEp) || startEp < 1 || endEp < 1) {
      setError("Enter a valid episode range.");
      return;
    }
    if (startEp > endEp) {
      setError("The first episode must be lower than or equal to the last episode.");
      return;
    }
    if (endEp > totalEps) {
      setError(`This title has ${totalEps} episodes. Choose a range inside 1–${totalEps}.`);
      return;
    }
    if (endEp - startEp + 1 > MAX_BATCH) {
      setError(`A batch can hold up to ${MAX_BATCH} episodes. Split a longer range into smaller batches.`);
      return;
    }

    let directoryHandle = dirRef.current;
    if (canPickFolder && !directoryHandle) {
      directoryHandle = await pickDownloadDirectory();
      if (directoryHandle) {
        dirRef.current = directoryHandle;
        setFolderName(directoryHandle.name || "Selected folder");
      }
    }

    const eps = [];
    for (let ep = startEp; ep <= endEp; ep++) eps.push(ep);
    setItems(eps.map((ep) => ({ ep, status: "waiting", percent: 0, message: "" })));
    setFailedEps([]);
    setRunning(true);
    const controller = new AbortController();
    abortRef.current = controller;
    await runQueue(eps, controller, directoryHandle);
  }

  async function retryFailed() {
    if (running || failedEps.length === 0) return;
    const eps = [...failedEps];
    setError("");
    setSummary("");
    setItems((prev) =>
      prev.map((item) =>
        eps.includes(item.ep) ? { ...item, status: "waiting", percent: 0, message: "" } : item,
      ),
    );
    setFailedEps([]);
    setRunning(true);
    const controller = new AbortController();
    abortRef.current = controller;
    await runQueue(eps, controller, dirRef.current);
  }

  function stop() {
    abortRef.current?.abort();
  }

  function close() {
    if (running) {
      abortRef.current?.abort();
      return;
    }
    onClose?.();
  }

  return (
    <div className="bd-overlay" role="dialog" aria-modal="true" aria-label="Batch download episodes" onClick={(event) => { if (event.target === event.currentTarget && !running) onClose?.(); }}>
      <style>{BATCH_CSS}</style>
      <div className="bd-panel">
        <div className="bd-head">
          <div>
            <h2 className="bd-title">Batch download</h2>
            <p className="bd-sub">
              {title} · {isDub ? "DUB" : "SUB"} · MP4 files that save to your device or Photos.
            </p>
          </div>
          <button type="button" className="bd-close" onClick={close} aria-label="Close batch download">
            <X size={16} />
          </button>
        </div>

        <div className="bd-body">
          <div className="bd-range">
            <label className="bd-field">
              From episode
              <input
                type="number"
                min="1"
                max={totalEps}
                value={from}
                onChange={(event) => setFrom(event.target.value)}
                disabled={running}
              />
            </label>
            <label className="bd-field">
              To episode
              <input
                type="number"
                min="1"
                max={totalEps}
                value={to}
                onChange={(event) => setTo(event.target.value)}
                disabled={running}
              />
            </label>
            <div className="bd-quick">
              <button type="button" className="bd-chip" onClick={() => applyQuick(3)} disabled={running}>Next 3</button>
              <button type="button" className="bd-chip" onClick={() => applyQuick(5)} disabled={running}>Next 5</button>
              <button type="button" className="bd-chip" onClick={() => applyQuick(10)} disabled={running}>Next 10</button>
            </div>
          </div>

          <div className="bd-note">
            <FolderOpen size={14} />
            <span>
              {canPickFolder
                ? "You will choose a folder once. Each MP4 is written straight into it, so long batches do not fill your browser memory."
                : handheld
                  ? "After each episode is ready, your phone opens the share sheet. Tap Save Video or Save to Photos. Keep this tab open."
                  : "Each episode saves to your Downloads folder as an MP4. If the browser asks, allow multiple downloads. Keep this tab open."}
              {" "}Up to {MAX_BATCH} episodes per batch. {count > 0 && Number.isFinite(count) ? `${count} selected.` : ""}
            </span>
          </div>

          {folderName && <p className="bd-item-msg" style={{ marginTop: 8 }}>Saving to folder: {folderName}</p>}
          {error && <p className="bd-error" role="alert">{error}</p>}

          {items.length > 0 && (
            <div className="bd-list">
              {items.map((item) => (
                <div key={item.ep} className="bd-item">
                  <div className="bd-item-top">
                    <span className="bd-item-name">Episode {item.ep}</span>
                    <span className="bd-status" data-state={item.status}>
                      {item.status === "done" && <CheckCircle2 size={12} />}
                      {item.status === "error" && <AlertTriangle size={12} />}
                      {(item.status === "downloading" || item.status === "converting" || item.status === "resolving" || item.status === "saving") && (
                        <Loader2 size={12} className="animate-spin" />
                      )}
                      {statusLabel(item.status)}
                      {item.percent > 0 && item.status !== "done" ? ` ${item.percent}%` : ""}
                    </span>
                  </div>
                  {item.message && <p className="bd-item-msg" title={item.message}>{item.message}</p>}
                  {item.status !== "waiting" && item.status !== "done" && item.status !== "error" && item.status !== "canceled" && (
                    <div className="bd-bar"><i style={{ width: `${Math.max(3, item.percent || 0)}%` }} /></div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bd-foot">
          <span className="bd-summary">{summary || (running ? "Downloading one episode at a time…" : "Ready when you are.")}</span>
          <div className="bd-actions">
            {running ? (
              <button type="button" className="bd-btn bd-btn-stop" onClick={stop}>
                <Square size={13} /> Stop
              </button>
            ) : (
              <>
                {failedEps.length > 0 && (
                  <button type="button" className="bd-btn" onClick={() => void retryFailed()}>
                    <RotateCcw size={13} /> Retry failed ({failedEps.length})
                  </button>
                )}
                <button type="button" className="bd-btn bd-btn-primary" onClick={() => void start()}>
                  <Download size={14} /> Download {count > 0 && Number.isFinite(count) ? `${count} episode${count === 1 ? "" : "s"}` : "episodes"}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
