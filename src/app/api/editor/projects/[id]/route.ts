import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { get, run } from "@/lib/db";
import type { Project } from "@/editor/types";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

async function ownedProject(id: string, userId: string) {
  return get<{ id: string; name: string; data: string; thumb: string | null; updated_at: string; created_at: string }>(
    "SELECT id, name, data, thumb, updated_at, created_at FROM editor_projects WHERE id = ? AND user_id = ?",
    id,
    userId,
  );
}

export async function GET(_request: Request, context: Context) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in to open this project" }, { status: 401 });
  const { id } = await context.params;
  const row = await ownedProject(id, user.id);
  if (!row) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  return NextResponse.json({
    id: row.id,
    name: row.name,
    data: JSON.parse(row.data) as Project,
    thumb: row.thumb,
    updatedAt: row.updated_at,
  });
}

export async function PUT(request: Request, context: Context) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in to save projects" }, { status: 401 });
  const { id } = await context.params;
  const existing = await ownedProject(id, user.id);
  if (!existing) return NextResponse.json({ error: "Project not found" }, { status: 404 });

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid request" }, { status: 400 });

  const name = typeof body.name === "string" && body.name.trim() ? body.name.trim().slice(0, 80) : existing.name;
  let data = existing.data;
  if (body.data && typeof body.data === "object") {
    const json = JSON.stringify({ ...(body.data as Project), id, name, updatedAt: new Date().toISOString() });
    if (json.length > 3_000_000) return NextResponse.json({ error: "Project data is too large" }, { status: 413 });
    data = json;
  }
  const thumb =
    typeof body.thumb === "string" && body.thumb.startsWith("data:image/") && body.thumb.length < 60_000
      ? body.thumb
      : existing.thumb;
  const now = new Date().toISOString();
  await run(
    "UPDATE editor_projects SET name = ?, data = ?, thumb = ?, updated_at = ? WHERE id = ? AND user_id = ?",
    name,
    data,
    thumb,
    now,
    id,
    user.id,
  );
  return NextResponse.json({ ok: true, updatedAt: now, name });
}

export async function DELETE(_request: Request, context: Context) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in to delete projects" }, { status: 401 });
  const { id } = await context.params;
  const existing = await ownedProject(id, user.id);
  if (!existing) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  await run("DELETE FROM editor_projects WHERE id = ? AND user_id = ?", id, user.id);
  return NextResponse.json({ ok: true });
}

export async function POST(_request: Request, context: Context) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Sign in to duplicate projects" }, { status: 401 });
  const { id } = await context.params;
  const existing = await ownedProject(id, user.id);
  if (!existing) return NextResponse.json({ error: "Project not found" }, { status: 404 });

  const newId = `prj_${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`;
  const project = JSON.parse(existing.data) as Project;
  project.id = newId;
  project.name = `${existing.name} copy`.slice(0, 80);
  project.createdAt = new Date().toISOString();
  project.updatedAt = project.createdAt;
  const now = new Date().toISOString();
  await run(
    "INSERT INTO editor_projects (id, user_id, name, data, thumb, updated_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    newId,
    user.id,
    project.name,
    JSON.stringify(project),
    existing.thumb,
    now,
    now,
  );
  return NextResponse.json({ project: { id: newId, name: project.name, thumb: existing.thumb, updatedAt: now } }, { status: 201 });
}
