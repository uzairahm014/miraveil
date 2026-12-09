import { getSessionUser } from "@/lib/auth";
import { all } from "@/lib/db";
import EditorDashboard from "@/editor/EditorDashboard";
import type { ProjectSummary } from "@/editor/types";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Editor",
  description: "A multi-track browser video editor with keyframes, speed ramps and real export.",
};

export default async function EditorPage() {
  const user = await getSessionUser();
  const rows = user
    ? await all<{ id: string; name: string; thumb: string | null; updated_at: string }>(
        "SELECT id, name, thumb, updated_at FROM editor_projects WHERE user_id = ? ORDER BY updated_at DESC LIMIT 40",
        user.id,
      )
    : [];
  const projects: ProjectSummary[] = rows.map((row) => ({
    id: row.id,
    name: row.name,
    thumb: row.thumb,
    updatedAt: row.updated_at,
  }));

  return <EditorDashboard signedIn={Boolean(user)} initialProjects={projects} />;
}
