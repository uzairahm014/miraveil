const SEARCH_HISTORY_KEY = "animevault:search-history:v1";
const QUEUE_KEY = "animevault:media-queue:v1";
const MAX_SEARCHES = 12;

function browserStorage() {
  return typeof window !== "undefined" ? window.localStorage : null;
}

function readJson(key, fallback) {
  try {
    const storage = browserStorage();
    if (!storage) return fallback;
    const value = storage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    browserStorage()?.setItem(key, JSON.stringify(value));
  } catch {
    // Private browsing and embedded webviews may deny local persistence.
  }
}

export function loadSearchHistory() {
  const value = readJson(SEARCH_HISTORY_KEY, []);
  return Array.isArray(value)
    ? value.filter((item) => typeof item === "string").slice(0, MAX_SEARCHES)
    : [];
}

export function rememberSearch(query) {
  const clean = String(query || "")
    .trim()
    .replace(/\s+/g, " ");
  if (!clean) return loadSearchHistory();
  const next = [
    clean,
    ...loadSearchHistory().filter((item) => item.toLowerCase() !== clean.toLowerCase()),
  ].slice(0, MAX_SEARCHES);
  writeJson(SEARCH_HISTORY_KEY, next);
  return next;
}

export function clearSearchHistory() {
  writeJson(SEARCH_HISTORY_KEY, []);
  return [];
}

export function loadMediaQueue() {
  const value = readJson(QUEUE_KEY, []);
  return Array.isArray(value) ? value : [];
}

function emitQueueChange(queue) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("animevault:media-queue-changed", { detail: { queue } }));
  }
}

export function saveMediaQueue(queue) {
  const next = Array.isArray(queue) ? queue.slice(0, 100) : [];
  writeJson(QUEUE_KEY, next);
  emitQueueChange(next);
  return next;
}

export function addToMediaQueue(item) {
  if (!item?.id) return loadMediaQueue();
  const next = [...loadMediaQueue().filter((entry) => entry.id !== item.id), item];
  return saveMediaQueue(next);
}

export function removeFromMediaQueue(id) {
  return saveMediaQueue(loadMediaQueue().filter((entry) => entry.id !== id));
}

export function clearMediaQueue() {
  return saveMediaQueue([]);
}

export function emitPlatformTask(detail) {
  if (typeof window === "undefined" || !detail?.id) return;
  window.dispatchEvent(
    new CustomEvent("animevault:task", {
      detail: { ...detail, updatedAt: Date.now() },
    }),
  );
}

export function emitMediaActivity({
  id,
  label,
  detail,
  status = "active",
  progress = null,
  view = "edits",
  media,
}) {
  emitPlatformTask({ id, kind: "media", label, detail, status, progress, view, media });
}
