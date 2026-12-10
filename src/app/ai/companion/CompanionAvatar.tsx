"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Box, Loader2, Plus, Trash2, Upload, Wand2 } from "lucide-react";
import {
  addVrmModel,
  getActiveVrmId,
  getVrmBlob,
  listVrmModels,
  removeVrmModel,
  setActiveVrmId,
  setAvatarMode,
  type VrmMeta,
} from "./vrmStore";
import type { CompanionConfig, CompanionState, Routine } from "./types";
import { MOTION_LABEL, type VrmExpression, type VrmMotion } from "./VrmStage";

const VrmStage = dynamic(() => import("./VrmStage"), {
  ssr: false,
  loading: () => (
    <div className="grid h-full place-items-center rounded-[20px] border border-white/[0.08] bg-[#080910]">
      <Loader2 size={18} className="animate-spin text-[#8b8b9e]" />
    </div>
  ),
});

type BuiltinModel = { id: string; name: string; url: string };

// CC0 VRoid sample characters. The licence is recorded in public/models/LICENSE.md.
const BUILTINS: BuiltinModel[] = [
  { id: "builtin:vivi", name: "Vivi", url: "/models/Vivi.vrm" },
  { id: "builtin:shibu", name: "Shibu", url: "/models/Sendagaya_Shibu.vrm" },
  { id: "builtin:shino", name: "Shino", url: "/models/Sendagaya_Shino.vrm" },
  { id: "builtin:vita", name: "Vita", url: "/models/Vita.vrm" },
];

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
  const [activeId, setActiveId] = useState<string>(BUILTINS[0].id);
  const [url, setUrl] = useState<string>(BUILTINS[0].url);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [expression, setExpression] = useState<VrmExpression>("neutral");
  const [shy, setShy] = useState(false);
  const [motion, setMotion] = useState<VrmMotion>("idle");
  const input = useRef<HTMLInputElement>(null);
  const handleVrmError = useCallback((error: string) => setMessage(error), []);
  const handleMotion = useCallback((next: VrmMotion) => {
    setMotion(next);
    if (next === "wave" || next === "eat") {
      setExpression("happy");
      setShy(false);
    } else if (next === "sleep") {
      setExpression("relaxed");
      setShy(true);
    } else if (next === "phone") {
      setExpression("surprised");
      setShy(false);
    } else if (next === "window") {
      setExpression("relaxed");
      setShy(false);
    } else {
      setExpression("neutral");
      setShy(false);
    }
  }, []);

  const refresh = useCallback(async (select?: string | null) => {
    const list = await listVrmModels();
    setModels(list);
    const saved = select !== undefined ? select : getActiveVrmId();
    const known = new Set([...BUILTINS.map((model) => model.id), ...list.map((model) => model.id)]);
    const next = saved && known.has(saved) ? saved : BUILTINS[0].id;
    setActiveId(next);
    setActiveVrmId(next);
    return next;
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await refresh();
        if (!cancelled) setAvatarMode("3d");
      } catch {
        if (!cancelled) setMessage("The local VRM library is not available in this browser. The built-in characters still work.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    const builtin = BUILTINS.find((model) => model.id === activeId);
    if (builtin) {
      setUrl(builtin.url);
      return;
    }
    if (!activeId) {
      setUrl(BUILTINS[0].url);
      return;
    }
    (async () => {
      try {
        const blob = await getVrmBlob(activeId);
        if (cancelled) return;
        if (!blob) {
          setUrl(BUILTINS[0].url);
          setMessage("That VRM is missing. Showing Vivi instead.");
          return;
        }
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
      await refresh(null);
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

  const activeUser = models.find((model) => model.id === activeId);
  const appearance = useMemo(
    () => ({ hairColor: config.hairColor, eyeColor: config.eyeColor, outfitColor: config.outfitColor }),
    [config.hairColor, config.eyeColor, config.outfitColor],
  );

  return (
    <div>
      <div className={`relative ${compact ? "aspect-[4/5]" : "aspect-[4/5] sm:aspect-[5/6]"}`}>
        <VrmStage
          url={url}
          expression={expression}
          blush={blush}
          name={config.name}
          appearance={appearance}
          roomTheme={config.room}
          accessory={config.accessory}
          hairStyle={config.hair}
          outfitStyle={config.outfitStyle}
          top={config.top}
          bottom={config.bottom}
          dress={config.dress}
          shoes={config.shoes}
          roomItems={config.roomItems}
          onError={handleVrmError}
          onMotionState={handleMotion}
        />

        <div className="absolute right-2.5 top-2.5 flex flex-wrap items-center justify-end gap-1.5">
          <span className="chip bg-black/55 backdrop-blur-md" title="The companion is a 3D character in a 3D room">
            <Box size={11} /> 3D
          </span>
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

        <div className="absolute left-2.5 top-2.5 max-w-[55%]">
          <select
            className="w-full rounded-full border border-white/10 bg-black/60 px-2.5 py-1 text-[0.62rem] text-white backdrop-blur-md outline-none"
            value={activeId}
            onChange={(event) => {
              setActiveId(event.target.value);
              setActiveVrmId(event.target.value);
              setAvatarMode("3d");
            }}
            aria-label="Choose a 3D character"
          >
            <optgroup label="Built-in CC0 characters">
              {BUILTINS.map((model) => (
                <option key={model.id} value={model.id}>
                  {model.name}
                </option>
              ))}
            </optgroup>
            {models.length > 0 && (
              <optgroup label="Your imported VRMs">
                {models.map((model) => (
                  <option key={model.id} value={model.id}>
                    {model.name}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </div>

        <span className="absolute bottom-2.5 right-2.5 chip bg-black/55 text-[0.6rem] backdrop-blur-md">
          Now: {routine.activity} · {MOTION_LABEL[motion]}
        </span>

        {shy && <span className="absolute right-3 top-14 chip bg-pink-400/20 text-pink-100">blush on</span>}
      </div>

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

      <div className="mt-2 flex flex-wrap items-center gap-2 text-[0.64rem] text-[#6f7083]">
        <span>
          {BUILTINS.length} built-in characters · {models.length} imported
        </span>
        <button type="button" className="inline-flex items-center gap-1 hover:text-white" onClick={() => input.current?.click()}>
          <Plus size={11} /> Add another
        </button>
        {activeUser && (
          <button
            type="button"
            className="inline-flex items-center gap-1 text-rose-300/80 hover:text-rose-200"
            onClick={() => void remove(activeUser.id)}
            disabled={busy}
          >
            <Trash2 size={11} /> Remove current
          </button>
        )}
        <span className="w-full text-[0.6rem] text-[#565769]">
          Built-in characters are CC0. Imported VRM files stay in this browser. Miraveil does not upload them.
        </span>
      </div>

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
