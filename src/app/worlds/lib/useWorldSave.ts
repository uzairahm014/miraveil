"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { DistrictDef } from "./defs";
import { normalizeFurniture } from "./furniture";
import { bumpDaily, normalizeDaily, todayKey } from "./missions";
import { normalizeNpcs } from "./npc-data";
import { defaultSave, WORLD_CHARACTERS, type MissionEvent, type WorldSave } from "./types";

export type SaveStatus = "idle" | "saving" | "saved" | "error";

/** Fill missing fields, clamp values and reset the daily block when the date changed. */
export function mergeSave(raw: Partial<WorldSave> | null | undefined, def: DistrictDef): WorldSave {
  const base = defaultSave(def.id, def.spawn);
  if (!raw || typeof raw !== "object") return { ...base, daily: normalizeDaily(null, todayKey()) };
  const merged: WorldSave = {
    ...base,
    ...raw,
    world: def.id,
    settings: { ...base.settings, ...(raw.settings ?? {}) },
    daily: normalizeDaily(raw.daily, todayKey()),
  };
  if (!WORLD_CHARACTERS.some((c) => c.id === merged.characterId)) merged.characterId = base.characterId;
  merged.shards = Array.isArray(merged.shards)
    ? [...new Set(merged.shards.filter((n) => typeof n === "number" && Number.isInteger(n) && n >= 0 && n < def.shardCount))]
    : [];
  merged.visited = Array.isArray(merged.visited) ? [...new Set(merged.visited.filter((v) => typeof v === "string"))] : [];
  for (const key of ["drinks", "arcadeBest", "reflexBest", "fortunes", "badges", "playtimeSec", "photoCount", "hangouts"] as const) {
    const n = Number(merged[key]);
    merged[key] = Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  }
  merged.furniture = normalizeFurniture(raw.furniture);
  merged.npcs = normalizeNpcs(raw.npcs, def.id);
  merged.fortuneLuck = typeof merged.fortuneLuck === "string" ? merged.fortuneLuck.slice(0, 80) : "";
  return merged;
}

/**
 * Owns all world progress: the browser save, the cloud save (through
 * /api/worlds/save), debounced sync and daily mission progress. The world
 * component only calls applySave / flushSave / bumpMission.
 */
export function useWorldSave(def: DistrictDef) {
  const [save, setSave] = useState<WorldSave>(() => mergeSave(null, def));
  const saveRef = useRef<WorldSave>(save);
  const [booted, setBooted] = useState(false);
  const [status, setStatus] = useState<SaveStatus>("idle");
  const cloudOkRef = useRef(true);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const readLocal = useCallback((): WorldSave | null => {
    try {
      const raw = localStorage.getItem(def.storageKey);
      if (!raw) return null;
      return mergeSave(JSON.parse(raw) as Partial<WorldSave>, def);
    } catch {
      return null;
    }
  }, [def]);

  const writeLocal = useCallback(
    (next: WorldSave) => {
      try {
        localStorage.setItem(def.storageKey, JSON.stringify(next));
      } catch {
        /* storage can be full or blocked */
      }
    },
    [def.storageKey],
  );

  const sendCloud = useCallback(
    (next: WorldSave) => {
      if (!cloudOkRef.current) return;
      setStatus("saving");
      fetch("/api/worlds/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ world: def.id, save: next }),
      })
        .then((res) => {
          if (res.status === 401 || res.status === 403) {
            cloudOkRef.current = false;
            setStatus("idle");
            return;
          }
          if (!res.ok) throw new Error("save failed");
          setStatus("saved");
        })
        .catch(() => setStatus("error"));
    },
    [def.id],
  );

  /* boot: local save first, then cloud save when it is newer */
  useEffect(() => {
    let cancelled = false;
    const local = readLocal();
    const initial = local ?? mergeSave(null, def);
    saveRef.current = initial;
    setSave(initial);
    setBooted(true);
    setStatus("idle");
    cloudOkRef.current = true;
    fetch(`/api/worlds/save?world=${encodeURIComponent(def.id)}`)
      .then(async (res) => {
        if (!res.ok) {
          if (res.status === 401 || res.status === 403) cloudOkRef.current = false;
          return;
        }
        const data = (await res.json()) as { save?: Partial<WorldSave> | null; savedAt?: string };
        if (!data.save || cancelled) return;
        const cloudSave = mergeSave({ ...data.save, savedAt: data.save.savedAt ?? data.savedAt }, def);
        const current = saveRef.current;
        const cloudTime = Date.parse(cloudSave.savedAt ?? "") || 0;
        const localTime = Date.parse(current.savedAt ?? "") || 0;
        if (cloudTime > localTime) {
          cloudSave.daily = normalizeDaily(cloudSave.daily, todayKey());
          saveRef.current = cloudSave;
          setSave(cloudSave);
          writeLocal(cloudSave);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [def, readLocal, writeLocal]);

  const applySave = useCallback(
    (patch: Partial<WorldSave>, cloud = true) => {
      const prev = saveRef.current;
      const next: WorldSave = {
        ...prev,
        ...patch,
        world: def.id,
        settings: patch.settings ? { ...patch.settings } : prev.settings,
        savedAt: new Date().toISOString(),
      };
      saveRef.current = next;
      setSave(next);
      writeLocal(next);
      if (cloud) {
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => sendCloud(next), 1300);
      }
    },
    [def.id, sendCloud, writeLocal],
  );

  /** Save now. Pass the engine snapshot to store position and counters too. */
  const flushSave = useCallback(
    (snapshot?: Partial<WorldSave> | null) => {
      const base = saveRef.current;
      let next = base;
      if (snapshot) {
        next = {
          ...base,
          ...snapshot,
          world: def.id,
          settings: base.settings,
          daily: base.daily,
          savedAt: new Date().toISOString(),
        };
        saveRef.current = next;
        setSave(next);
        writeLocal(next);
      }
      if (cloudOkRef.current) {
        try {
          void fetch("/api/worlds/save", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ world: def.id, save: next }),
            keepalive: true,
          }).catch(() => undefined);
        } catch {
          /* ignore */
        }
      }
    },
    [def.id, writeLocal],
  );

  /** Add progress for a daily mission event. */
  const bumpMission = useCallback(
    (event: MissionEvent, amount = 1) => {
      const prev = saveRef.current;
      const nextDaily = bumpDaily(def.id, prev.daily, todayKey(), event, amount);
      if (nextDaily) applySave({ daily: nextDaily });
    },
    [applySave, def.id],
  );

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  return { save, saveRef, booted, status, applySave, flushSave, bumpMission, cloudOkRef };
}
