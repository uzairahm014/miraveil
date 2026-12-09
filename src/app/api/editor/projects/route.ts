import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { all, get, run, uid } from "@/lib/db";
import type { Asset, Clip, Project, Track } from "@/editor/types";

export const dynamic = "force-dynamic";

const MAX_DATA = 3_000_000;

function validateProject(data: unknown): data is Project {
  if (!data || typeof data !== "object") return false;
  const project = data as Partial<Project>;
  return (
    typeof project.name === "string" &&
    typeof project.width === "number" &&
    typeof project.height === "number" &&
    Array.isArray(project.tracks) &&
    Array.isArray(project.clips) &&
    Array.isArray(project.assets)
  );
}

function cleanProject(data: Project, id: string, name: string): Project {
  const now = new Date().toISOString();
  return {
    ...data,
    id,
    name: name.slice(0, 80),
    width: Math.max(160, Math.min(7680, Math.round(data.width))),
    height: Math.max(160, Math.min(7680, Math.round(data.height))),
    fps: Math.max(12, Math.min(120, Math.round(data.fps || 30))),
    tracks: data.tracks as Track[],
    clips: data.clips as Clip[],
    assets: data.assets as Asset[],
    createdAt: data.createdAt || now,
    updatedAt: now,
  };
}

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in to sync projects" }, { status: 401 });
  const rows = await all<{ id: string; name: string; thumb: string | null; updated_at: string }>(
    "SELECT id, name, thumb, updated_at FROM editor_projects WHERE user_id = ? ORDER BY updated_at DESC",
    user.id,
  );
  const projects = rows.map((row) => ({ id: row.id, name: row.name, thumb: row.thumb, updatedAt: row.updated_at }));
  return NextResponse.json({ projects });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in to save projects" }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid request" }, { status: 400 });

  const rawName = typeof body.name === "string" && body.name.trim() ? body.name.trim() : "Untitled edit";
  const id = uid("prj_");
  const data: Project = validateProject(body.data)
    ? cleanProject(body.data, id, rawName)
    : {
        id,
        name: rawName.slice(0, 80),
        width: 1920,
        height: 1080,
        fps: 30,
        background: "#05050a",
        tracks: [
          { id: "track-video", name: "Video 1", kind: "video", locked: false, muted: false, hidden: false },
          { id: "track-overlay", name: "Overlay", kind: "overlay", locked: false, muted: false, hidden: false },
          { id: "track-text", name: "Titles", kind: "text", locked: false, muted: false, hidden: false },
          { id: "track-audio", name: "Audio", kind: "audio", locked: false, muted: false, hidden: false },
        ],
        clips: [],
        assets: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

  const json = JSON.stringify(data);
  if (json.length > MAX_DATA) return NextResponse.json({ error: "Project data is too large to save" }, { status: 413 });

  const now = new Date().toISOString();
  await run(
    "INSERT INTO editor_projects (id, user_id, name, data, thumb, updated_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    id,
    user.id,
    data.name,
    json,
    typeof body.thumb === "string" && body.thumb.length < 60_000 ? body.thumb : null,
    now,
    now,
  );
  const saved = await get<{ id: string; name: string; thumb: string; updated_at: string }>(
    "SELECT id, name, thumb, updated_at FROM editor_projects WHERE id = ?",
    id,
  );
  return NextResponse.json({ project: saved, data }, { status: 201 });
}
