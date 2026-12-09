"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Box, Loader2, Plus, Sparkles, Trash2, Upload, Wand2 } from "lucide-react";
import CompanionScene from "./CompanionScene";
import {
  addVrmModel,
  getActiveVrmId,
  getAvatarMode,
  getVrmBlob,
  listVrmModels,
  removeVrmModel,
  setActiveVrmId,
  setAvatarMode,
  type VrmMeta,
} from "./vrmStore";
import type { CompanionConfig, CompanionState, Routine } from "./types";
import type { VrmExpression } from "./VrmStage";

const VrmStage = dynamic(() => import("./VrmStage"), {
  ssr: false,
  loading: () => (
    <div className="grid h-full place-items-center rounded-[20px] border border-white/[0.08] bg-[#080910]">
      <Loader2 size={18} className="animate-spin text-[#8b8b9e]" />
    </div>
  ),
});

const EXPRESSIONS: { id: VrmExpression; label: string }[] = [
  { id: "neutral", label: "Calm" },
  { id: "happy", label: "Happy" },
  { id: "relaxed", label: "Soft" },
  { id: "surprised", label: "Surprised" },
  { id: "angry", label: "Pout" },
  { id: "sad", label: "Sad" },
];

export default function CompanionAvatar({
  config,
  state,
  routine,
  compact = false,
}: {
  config: CompanionConfig;
  state: CompanionState;
  routine: Routine;
  compact?: boolean;
}) {
  const [models, setModels] = useState<VrmMeta[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [mode, setMode] = useState<"art" | "3d">("art");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [expression, setExpression] = useState<VrmExpression>("neutral");
  const [shy, setShy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const handleVrmError = useCallback((error: string) => setMessage(error), []);

  const refresh = useCallback(async (select?: string | null) => {
    const list = await listVrmModels();
    setModels(list);
    const saved = select !== undefined ? select : getActiveVrmId();
    const next = saved && list.some((model) => model.id === saved) ? saved : list[0]?.id ?? null;
    setActiveId(next);
    setActiveVrmId(next);
    return next;
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const next = await refresh();
        if (cancelled) return;
        setMode(next && getAvatarMode() === "3d" ? "3d" : "art");
      } catch {
        setMessage("The local VRM library is not available in this browser.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    if (!activeId) {
      setUrl(null);
      return;
    }
    (async () => {
      try {
        const blob = await getVrmBlob(activeId);
        if (!blob || cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      } catch {
        if (!cancelled) setMessage("That VRM could not be opened.");
      }
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [activeId]);

  async function upload(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setMessage(null);
    try {
      const meta = await addVrmModel(file);
      await refresh(meta.id);
      setMode("3d");
      setAvatarMode("3d");
      setMessage(`${meta.name} loaded. It stays in this browser.`);
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Could not add that VRM.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  async function remove(id: string) {
    setBusy(true);
    try {
      await removeVrmModel(id);
      const next = await refresh(null);
      if (!next) {
        setMode("art");
        setAvatarMode("art");
      }
      setMessage("Removed from this browser.");
    } catch {
      setMessage("Could not remove that VRM.");
    } finally {
      setBusy(false);
    }
  }

  const blush = useMemo(() => {
    const base = 0.12 + state.affection / 220 + (config.relationship === "partner" ? 0.12 : 0) + (config.relationship === "close" ? 0.07 : 0);
    return Math.min(0.72, base + (expression === "happy" ? 0.12 : 0) + (shy ? 0.3 : 0));
  }, [state.affection, config.relationship, expression, shy]);

  const active = models.find((model) => model.id === activeId);
  const show3d = mode === "3d" && Boolean(url);

  return (
    <div>
      <div className={`relative ${compact ? "aspect-[4/5]" : "aspect-[4/5] sm:aspect-[5/6]"}`}>
        {show3d ? (
          <VrmStage
            url={url as string}
            expression={expression}
            blush={blush}
            name={config.name}
            onError={handleVrmError}
          />
        ) : (
          <div className="h-full [&_.scene]:h-full [&_svg]:h-full [&_svg]:object-cover">
            <CompanionScene config={config} state={state} routine={routine} compact={compact} />
          </div>
        )}

        <div className="absolute right-2.5 top-2.5 flex flex-wrap items-center justify-end gap-1.5">
          <button
            type="button"
            className="chip bg-black/55 backdrop-blur-md"
            onClick={() => {
              const next = mode === "3d" ? "art" : "3d";
              if (next === "3d" && !activeId) {
                input.current?.click();
                return;
              }
              setMode(next);
              setAvatarMode(next);
            }}
            title={show3d ? "Switch to the original 2D art" : "Switch to your VRM avatar"}
          >
            {show3d ? <Sparkles size={11} /> : <Box size={11} />} {show3d ? "2D art" : "3D VRM"}
          </button>
          <button
            type="button"
            className="chip bg-black/55 backdrop-blur-md"
            onClick={() => input.current?.click()}
            disabled={busy}
            title="Import a VRM file from this computer"
          >
            {busy ? <Loader2 size={11} className="animate-spin" /> : <Upload size={11} />} Import
          </button>
        </div>

        {models.length > 1 && show3d && (
          <div className="absolute left-2.5 top-2.5 max-w-[55%]">
            <select
              className="w-full rounded-full border border-white/10 bg-black/60 px-2.5 py-1 text-[0.62rem] text-white backdrop-blur-md outline-none"
              value={activeId ?? ""}
              onChange={(event) => {
                setActiveId(event.target.value);
                setActiveVrmId(event.target.value);
                setMode("3d");
                setAvatarMode("3d");
              }}
              aria-label="Choose a VRM avatar"
            >
              {models.map((model) => (
                <option key={model.id} value={model.id}>
                  {model.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {shy && <span className="absolute right-3 top-14 chip bg-pink-400/20 text-pink-100">blush on</span>}
      </div>

      {show3d && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {EXPRESSIONS.map((item) => (
            <button
              key={item.id}
              type="button"
              className="chip"
              onClick={() => {
                setExpression(item.id);
                setShy(item.id === "relaxed" || item.id === "happy");
              }}
              style={{
                borderColor:
                  expression === item.id ? "color-mix(in srgb, var(--t-accent-2) 55%, transparent)" : undefined,
                color: expression === item.id ? "white" : undefined,
              }}
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            className="chip"
            onClick={() => {
              setShy(true);
              setExpression("happy");
            }}
          >
            <Wand2 size={11} /> Blush
          </button>
        </div>
      )}

      {models.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-[0.64rem] text-[#6f7083]">
          <span>
            {models.length} VRM{models.length === 1 ? "" : "s"} in your local library
          </span>
          <button type="button" className="inline-flex items-center gap-1 hover:text-white" onClick={() => input.current?.click()}>
            <Plus size={11} /> Add another
          </button>
          {active && (
            <button
              type="button"
              className="inline-flex items-center gap-1 text-rose-300/80 hover:text-rose-200"
              onClick={() => void remove(active.id)}
              disabled={busy}
            >
              <Trash2 size={11} /> Remove current
            </button>
          )}
          <span className="w-full text-[0.6rem] text-[#565769]">
            VRM files stay in this browser. Miraveil does not upload or redistribute them. No third-party character
            files are bundled.
          </span>
        </div>
      )}

      {message && <p className="mt-2 text-[0.66rem] leading-relaxed text-[#a6a6b8]">{message}</p>}

      <input
        ref={input}
        type="file"
        accept=".vrm,application/octet-stream"
        className="hidden"
        onChange={(event) => void upload(event.target.files?.[0])}
      />
    </div>
  );
}
