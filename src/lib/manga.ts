/**
 * Client-safe manga helpers.
 *
 * Holds the local library (IndexedDB) for CBZ/ZIP files and the sort and label
 * utilities shared by the manga pages. Server database access lives in
 * `src/app/manga/queries.ts`.
 */

export type MangaSummary = {
  id: number;
  title: string;
  title_english: string | null;
  description: string | null;
  cover: string | null;
  banner: string | null;
  colour: string | null;
  genres: string[];
  score: number | null;
  popularity: number | null;
  chapters: number | null;
  volumes: number | null;
  status: string | null;
  format: string | null;
  year: number | null;
  site_url: string | null;
  /** Verified official publisher destinations returned by AniList, when present. */
  official_links?: { site: string; url: string }[];
  origin: "anilist" | "admin" | "community";
  published: boolean;
};

export const STATUS_LABEL: Record<string, string> = {
  FINISHED: "Finished",
  RELEASING: "Releasing",
  NOT_YET_RELEASED: "Upcoming",
  HIATUS: "On hold",
  CANCELLED: "Cancelled",
};

export function statusLabel(status: string | null): string {
  if (!status) return "Unknown";
  return STATUS_LABEL[status] ?? status.replaceAll("_", " ").toLowerCase();
}

export function mangaTitle(manga: { title: string; title_english?: string | null }): string {
  return manga.title_english || manga.title;
}

export function formatCount(n: number | null | undefined): string {
  if (n === null || n === undefined) return "—";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}m`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

export const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

export function naturalSort<T>(items: T[], key: (item: T) => string): T[] {
  return [...items].sort((a, b) => collator.compare(key(a), key(b)));
}

/* ------------------------------- local library ------------------------------ */

export type LocalBook = {
  id: string;
  title: string;
  mangaId: number | null;
  chapter: string;
  chapterId?: string;
  fileName: string;
  kind: "archive" | "images";
  blob?: Blob;
  images?: Blob[];
  pageCount: number;
  updatedAt: string;
};

const DB_NAME = "miraveil-manga";
const STORE = "books";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is not available in this browser"));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE)) {
        database.createObjectStore(STORE, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open local storage"));
  });
}

function tx<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (database) =>
      new Promise<T>((resolve, reject) => {
        const transaction = database.transaction(STORE, mode);
        const request = work(transaction.objectStore(STORE));
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error("Local storage request failed"));
        transaction.oncomplete = () => database.close();
      }),
  );
}

export async function saveLocalBook(book: LocalBook): Promise<void> {
  await tx("readwrite", (store) => store.put(book));
}

export async function listLocalBooks(): Promise<LocalBook[]> {
  const books = await tx<LocalBook[]>("readonly", (store) => store.getAll());
  return books.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
}

export async function deleteLocalBook(id: string): Promise<void> {
  await tx("readwrite", (store) => store.delete(id));
}

/* ------------------------------- archive parsing ----------------------------- */

const IMAGE_EXT = /\.(jpe?g|png|webp|gif|avif|bmp)$/i;

export function bookKey(mangaId: number | null, title: string): string {
  return `${mangaId ?? "local"}:${title.toLowerCase().replace(/\s+/g, "-")}`;
}

export function localProgressKey(key: string): string {
  return `miraveil.manga.progress.${key}`;
}

export function readLocalProgress(key: string): { page: number; chapter: string } | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(localProgressKey(key));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { page?: number; chapter?: string };
    return { page: Math.max(0, Number(parsed.page ?? 0)), chapter: String(parsed.chapter ?? "") };
  } catch {
    return null;
  }
}

export function writeLocalProgress(key: string, page: number, chapter: string) {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(localProgressKey(key), JSON.stringify({ page, chapter, at: Date.now() }));
  } catch {
    /* storage may be blocked */
  }
}

export type ParsedArchive = {
  pages: { name: string; blob: Blob }[];
  pageCount: number;
};

function mimeFor(name: string): string {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  if (ext === "gif") return "image/gif";
  if (ext === "avif") return "image/avif";
  if (ext === "bmp") return "image/bmp";
  return "image/jpeg";
}

export async function parseArchiveFile(file: File): Promise<ParsedArchive> {
  const { unzip } = await import("fflate");
  const data = new Uint8Array(await file.arrayBuffer());
  const entries = await new Promise<Record<string, Uint8Array>>((resolve, reject) => {
    unzip(data, (error, result) => {
      if (error) reject(new Error("This archive could not be read. It may be corrupt or encrypted."));
      else resolve(result);
    });
  });
  const pages = Object.entries(entries)
    .filter(([name]) => IMAGE_EXT.test(name) && !name.startsWith("__MACOSX/") && !name.split("/").some((part) => part.startsWith(".")))
    .sort(([a], [b]) => collator.compare(a, b))
    .map(([name, bytes]) => ({
      name,
      blob: new Blob([new Uint8Array(bytes)], { type: mimeFor(name) }),
    }));
  return { pages, pageCount: pages.length };
}

export function imagesToPages(files: File[]): { name: string; blob: Blob }[] {
  return naturalSort(
    files.filter((file) => file.type.startsWith("image/")),
    (file) => file.name,
  ).map((file) => ({ name: file.name, blob: file }));
}

export function isArchiveName(name: string): boolean {
  return /\.(cbz|zip)$/i.test(name);
}

export function unsupportedReason(name: string): string | null {
  if (/\.cbr$/i.test(name)) {
    return "CBR (RAR) archives are not supported yet. Convert the file to CBZ or ZIP, then import it here.";
  }
  if (/\.pdf$/i.test(name)) {
    return "PDF reading is not supported yet. Export the pages as images and import them as a folder.";
  }
  if (/\.rar$/i.test(name)) {
    return "RAR archives are not supported yet. Convert the file to CBZ or ZIP.";
  }
  return null;
}

export function pageLabel(index: number, total: number): string {
  return `${Math.min(index + 1, Math.max(total, 1))} / ${Math.max(total, 1)}`;
}
