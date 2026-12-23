import data from "@/data/updates.json";

export type UpdateEntry = {
  version: string;
  title: string;
  date: string;
  summary: string;
  features: string[];
  source?: string;
};

export type UpdateLog = {
  updatedAt: string;
  latest: string;
  entries: UpdateEntry[];
  syncedAt?: string;
  syncedFrom?: string;
};

export function loadUpdates(): UpdateLog {
  const log = data as UpdateLog;
  return {
    updatedAt: log.updatedAt,
    latest: log.latest,
    entries: log.entries,
    syncedAt: log.syncedAt,
    syncedFrom: log.syncedFrom,
  };
}

export function compareVersion(a: string, b: string): number {
  const pa = a.split(".").map((part) => Number(part) || 0);
  const pb = b.split(".").map((part) => Number(part) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}
