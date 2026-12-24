"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Box, Loader2, Plus, Trash2, Upload } from "lucide-react";
import { COMPANION_MODELS } from "@/lib/companion-models";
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
import { MOTION_LABEL, type TimeOfDay, type VrmExpression, type VrmMotion } from "./VrmStage";

const VrmStage = dynamic(() => import("./VrmStage"), {
  ssr: false,
  loading: () => (
    <div className="grid h-full place-items-center rounded-[20px] border border-white/[0.08] bg-[#080910]">
      <Loader2 size={18} className="animate-spin text-[#8b8b9e]" />
    </div>
  ),
});

type BuiltinModel = { id: string; name: string; url: string };

// CC0 characters. The licence is recorded in public/models/LICENSE.md.
const BUILTINS: BuiltinModel[] = COMPANION_MODELS.map((model) => ({ id: model.id, name: model.name, url: model.file }));

const EXPRESSIONS: { id: VrmExpression; label: string }[] = [
  { id: "neutral", label: "Neutral" },
  { id: "smile", label: "Smile" },
  { id: "softSmile", label: "Soft smile" },
  { id: "blush", label: "Blush" },
  { id: "surprised", label: "Surprised" },
  { id: "shy", label: "Shy" },
  { id: "sleep", label: "Sleep" },
];

const TIME_LABEL: Record<TimeOfDay, string> = {
  morning: "Morning light",
  day: "Daylight",
  evening: "Evening",
  night: "Night",
};

export default function CompanionAvatar({
  config,
  state,
  routine,
  compact = false,
  reactionSignal = 0,
  activitySignal = 0,
  sleeping = false,
  speaking = false,
  emotionExpression = null,
}: {
  config: CompanionConfig;
  state: CompanionState;
  routine: Routine;
  compact?: boolean;
  reactionSignal?: number;
  activitySignal?: number;
  sleeping?: boolean;
  speaking?: boolean;
  /** Animated emotion from a chat reply or action. Null keeps the manual expression picker. */
  emotionExpression?: VrmExpression | null;
}) {
  const [models, setModels] = useState<VrmMeta[]>([]);
  const [activeId, setActiveId] = useState<string>(BUILTINS[0].id);
  const [url, setUrl] = useState<string>(BUILTINS[0].url);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [expression, setExpression] = useState<VrmExpression>("neutral");
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>("night");
  const [motion, setMotion] = useState<VrmMotion>("idle");
  const input = useRef<HTMLInputElement>(null);
  const handleVrmError = useCallback((error: string) => setMessage(error), []);
  const handleMotion = useCallback((next: VrmMotion) => {
    setMotion(next);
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
        const wanted = new URLSearchParams(window.location.search).get("model");
        await refresh(wanted ?? undefined);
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
    if (expression === "blush") return 0.95;
    if (expression === "shy") return 0.72;
    if (expression === "sleep") return 0;
    return Math.min(0.3, 0.06 + state.affection / 500 + (expression === "smile" ? 0.08 : 0));
  }, [state.affection, expression]);

  const activeUser = models.find((model) => model.id === activeId);
  const appearance = useMemo(
    () => ({ hairColor: config.hairColor, eyeColor: config.eyeColor, outfitColor: config.outfitColor }),
    [config.hairColor, config.eyeColor, config.outfitColor],
  );

  return (
    <div data-speaking={speaking ? "true" : "false"} data-expression={emotionExpression ?? expression}>
      <div className={`relative ${compact ? "aspect-[4/5]" : "aspect-[4/5] sm:aspect-[5/6]"}`}>
        <VrmStage
          url={url}
          expression={emotionExpression && emotionExpression !== "neutral" ? emotionExpression : expression}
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
          reactionSignal={reactionSignal}
          activitySignal={activitySignal}
          sleeping={sleeping}
          speaking={speaking}
          onError={handleVrmError}
          onMotionState={handleMotion}
          onTimeOfDay={setTimeOfDay}
        />

        {/* Soft cinematic vignette over the 3D room for depth and focus. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(125% 95% at 50% 42%, transparent 46%, rgba(3,4,10,0.28) 80%, rgba(3,4,10,0.62) 100%)",
            boxShadow: "inset 0 0 90px rgba(0,0,0,0.32)",
          }}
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

        <span
          data-testid="time-of-day"
          className="absolute left-2.5 top-14 chip bg-black/55 text-[0.58rem] backdrop-blur-md"
          title="Lighting follows the device clock"
        >
          {TIME_LABEL[timeOfDay]}
        </span>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-1.5" data-testid="expression-picker">
        {EXPRESSIONS.map((item) => (
          <button
            key={item.id}
            type="button"
            data-testid={`expression-${item.id}`}
            className="chip"
            onClick={() => setExpression(item.id)}
            style={{
              borderColor:
                expression === item.id ? "color-mix(in srgb, var(--t-accent-2) 55%, transparent)" : undefined,
              color: expression === item.id ? "white" : undefined,
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-2 text-[0.64rem] text-[#6f7083]">
        <span>
          {BUILTINS.length} built-in characters · {models.length} imported
        </span>
        <Link href="/ai/companion/library" className="inline-flex items-center gap-1 hover:text-white">
          Library
        </Link>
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
