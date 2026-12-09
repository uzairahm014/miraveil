import { getSessionUser } from "@/lib/auth";
import { get } from "@/lib/db";
import EditorWorkspace from "@/editor/EditorWorkspace";
import type { Project } from "@/editor/types";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Editing",
};

type Props = { params: Promise<{ id: string }> };

export default async function EditorProjectPage({ params }: Props) {
  const { id } = await params;
  const user = await getSessionUser();

  if (id.startsWith("local-")) {
    return <EditorWorkspace projectId={id} initialProject={null} signedIn={Boolean(user)} access="ok" />;
  }

  if (!user) {
    return <EditorWorkspace projectId={id} initialProject={null} signedIn={false} access="signin" />;
  }

  const row = await get<{ data: string }>("SELECT data FROM editor_projects WHERE id = ? AND user_id = ?", id, user.id);
  if (!row) {
    return <EditorWorkspace projectId={id} initialProject={null} signedIn access="missing" />;
  }

  let project: Project | null = null;
  try {
    project = JSON.parse(row.data) as Project;
  } catch {
    project = null;
  }

  return <EditorWorkspace projectId={id} initialProject={project} signedIn access="ok" />;
}
