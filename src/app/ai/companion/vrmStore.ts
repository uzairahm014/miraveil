export type VrmMeta = {
  id: string;
  name: string;
  size: number;
  addedAt: string;
};

type VrmRecord = VrmMeta & { blob: Blob };

const DB_NAME = "miraveil-vrm";
const STORE = "models";
const ACTIVE_KEY = "miraveil.vrm.active";
const MODE_KEY = "miraveil.avatar.mode";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open the local VRM library."));
  });
}

async function withStore<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const request = work(tx.objectStore(STORE));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("The local VRM library failed."));
    tx.oncomplete = () => db.close();
  });
}

export async function listVrmModels(): Promise<VrmMeta[]> {
  const rows = await withStore<VrmRecord[]>("readonly", (store) => store.getAll() as IDBRequest<VrmRecord[]>);
  return rows
    .map(({ id, name, size, addedAt }) => ({ id, name, size, addedAt }))
    .sort((a, b) => b.addedAt.localeCompare(a.addedAt));
}

export async function addVrmModel(file: File): Promise<VrmMeta> {
  if (!file.name.toLowerCase().endsWith(".vrm")) throw new Error("Choose a .vrm file.");
  if (file.size > 80 * 1024 * 1024) throw new Error("Keep each VRM under 80 MB.");
  const quota = navigator.storage?.estimate ? await navigator.storage.estimate() : null;
  if (quota?.quota && quota.usage && quota.usage + file.size > quota.quota * 0.9) {
    throw new Error("Browser storage is nearly full. Remove a VRM first.");
  }
  const meta: VrmMeta = {
    id: crypto.randomUUID(),
    name: file.name.replace(/\.vrm$/i, "").slice(0, 60) || "Untitled VRM",
    size: file.size,
    addedAt: new Date().toISOString(),
  };
  await withStore("readwrite", (store) => store.put({ ...meta, blob: file }));
  return meta;
}

export async function getVrmBlob(id: string): Promise<Blob | null> {
  const record = await withStore<VrmRecord | undefined>("readonly", (store) => store.get(id) as IDBRequest<VrmRecord | undefined>);
  return record?.blob ?? null;
}

export async function removeVrmModel(id: string): Promise<void> {
  await withStore("readwrite", (store) => store.delete(id));
  if (getActiveVrmId() === id) setActiveVrmId(null);
}

export function getActiveVrmId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_KEY);
  } catch {
    return null;
  }
}

export function setActiveVrmId(id: string | null) {
  try {
    if (id) localStorage.setItem(ACTIVE_KEY, id);
    else localStorage.removeItem(ACTIVE_KEY);
  } catch {
    /* private mode */
  }
}

export function getAvatarMode(): "art" | "3d" {
  try {
    return localStorage.getItem(MODE_KEY) === "3d" ? "3d" : "art";
  } catch {
    return "art";
  }
}

export function setAvatarMode(mode: "art" | "3d") {
  try {
    localStorage.setItem(MODE_KEY, mode);
  } catch {
    /* private mode */
  }
}
