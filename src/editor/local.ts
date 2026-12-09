import type { Project, ProjectSummary } from "./types";

const INDEX = "miraveil.editor.local.index";
const PROJECT_PREFIX = "miraveil.editor.project.";

function readIndex(): ProjectSummary[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(INDEX) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is ProjectSummary => Boolean(item && item.id && item.name));
  } catch {
    return [];
  }
}

function writeIndex(items: ProjectSummary[]) {
  try {
    // Thumbnails are compressed JPEGs; cap the index so localStorage stays healthy.
    const trimmed = items.slice(0, 24).map((item) => ({
      ...item,
      thumb: item.thumb && item.thumb.length < 40_000 ? item.thumb : null,
    }));
    localStorage.setItem(INDEX, JSON.stringify(trimmed));
  } catch {
    /* storage may be full */
  }
}

export function listLocalProjects(): ProjectSummary[] {
  return readIndex().map((item) => ({ ...item, local: true }));
}

export function saveLocalProject(project: Project, thumb: string | null) {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(PROJECT_PREFIX + project.id, JSON.stringify(project));
  } catch {
    // Fall back to a copy without thumbnails so the project still survives.
    return;
  }
  const summary: ProjectSummary = {
    id: project.id,
    name: project.name,
    thumb: thumb ?? null,
    updatedAt: project.updatedAt,
    local: true,
  };
  const index = readIndex().filter((item) => item.id !== project.id);
  index.unshift(summary);
  writeIndex(index);
}

export function readLocalProject(id: string): Project | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(PROJECT_PREFIX + id);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Project;
    if (!parsed || !Array.isArray(parsed.clips) || !Array.isArray(parsed.tracks)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function deleteLocalProject(id: string) {
  if (typeof localStorage === "undefined") return;
  localStorage.removeItem(PROJECT_PREFIX + id);
  writeIndex(readIndex().filter((item) => item.id !== id));
}

export function renameLocalProject(id: string, name: string) {
  const project = readLocalProject(id);
  if (!project) return;
  project.name = name;
  project.updatedAt = new Date().toISOString();
  saveLocalProject(project, null);
  const index = readIndex().map((item) => (item.id === id ? { ...item, name, updatedAt: project.updatedAt } : item));
  writeIndex(index);
}

export function localProjectExists(id: string): boolean {
  if (typeof localStorage === "undefined") return false;
  return Boolean(localStorage.getItem(PROJECT_PREFIX + id));
}

export function saveRecoveryBackup(project: Project): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(`${PROJECT_PREFIX}${project.id}.recovery`, JSON.stringify(project));
  } catch {
    /* ignore */
  }
}

export function readRecoveryBackup(id: string): Project | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(`${PROJECT_PREFIX}${id}.recovery`);
    if (!raw) return null;
    return JSON.parse(raw) as Project;
  } catch {
    return null;
  }
}
