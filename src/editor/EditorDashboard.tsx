"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Clapperboard,
  Clock3,
  Copy,
  FileDown,
  FileUp,
  FolderOpen,
  Loader2,
  Lock,
  Plus,
  Scissors,
  Sparkles,
  Trash2,
} from "lucide-react";
import { TEMPLATES } from "./presets";
import { deleteLocalProject, listLocalProjects, readLocalProject, renameLocalProject, saveLocalProject } from "./local";
import { deleteProjectMedia } from "./idb";
import { makeProject, type Project, type ProjectSummary } from "./types";
import { projectFromTemplateFile, slugify, templateEnvelope } from "./templates";

function downloadJson(value: unknown, filename: string) {
  const blob = new Blob([JSON.stringify(value, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function ago(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diff) || diff < 0) return "just now";
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

export default function EditorDashboard({
  signedIn,
  initialProjects,
}: {
  signedIn: boolean;
  initialProjects: ProjectSummary[];
}) {
  const router = useRouter();
  const [name, setName] = useState("Untitled edit");
  const [template, setTemplate] = useState(TEMPLATES[0].id);
  const [projects, setProjects] = useState<ProjectSummary[]>(initialProjects);
  const [localProjects, setLocalProjects] = useState<ProjectSummary[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [templateBusy, setTemplateBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const importRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setLocalProjects(listLocalProjects());
  }, []);

  const allProjects = useMemo(() => {
    const seen = new Set(projects.map((p) => p.id));
    return [...projects, ...localProjects.filter((p) => !seen.has(p.id))].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
    );
  }, [projects, localProjects]);

  async function createProject() {
    const chosen = TEMPLATES.find((item) => item.id === template);
    const base = chosen ? chosen.build() : makeProject(name.trim() || "Untitled edit");
    if (name.trim() && !chosen) base.name = name.trim();
    base.name = (name.trim() || chosen?.name || "Untitled edit").slice(0, 80);
    setBusy("create");
    setError(null);

    if (!signedIn) {
      base.id = `local-${crypto.randomUUID().slice(0, 8)}`;
      base.createdAt = new Date().toISOString();
      base.updatedAt = base.createdAt;
      saveLocalProject(base, null);
      router.push(`/editor/${base.id}`);
      return;
    }

    try {
      const res = await fetch("/api/editor/projects", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: base.name, data: base }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Could not create the project");
      const payload = (await res.json()) as { project: ProjectSummary; data: Project };
      router.push(`/editor/${payload.project.id}`);
    } catch (caught) {
      setBusy(null);
      setError(caught instanceof Error ? caught.message : "Could not create the project");
    }
  }

  async function duplicate(project: ProjectSummary) {
    setBusy(`duplicate-${project.id}`);
    setError(null);
    try {
      if (signedIn && !project.local) {
        const res = await fetch(`/api/editor/projects/${project.id}`, { method: "POST" });
        if (!res.ok) throw new Error("Could not duplicate the project");
        const payload = (await res.json()) as { project: ProjectSummary };
        setProjects((current) => [{ ...payload.project, thumb: null }, ...current]);
      } else {
        const source = readLocalProject(project.id);
        if (!source) throw new Error("The local project could not be read");
        const copy: Project = {
          ...JSON.parse(JSON.stringify(source)),
          id: `local-${crypto.randomUUID().slice(0, 8)}`,
          name: `${source.name} copy`,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        saveLocalProject(copy, null);
        setLocalProjects(listLocalProjects());
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not duplicate the project");
    } finally {
      setBusy(null);
    }
  }

  async function remove(project: ProjectSummary) {
    if (!window.confirm(`Delete “${project.name}”? This cannot be undone.`)) return;
    setBusy(`delete-${project.id}`);
    setError(null);
    try {
      if (signedIn && !project.local) {
        const res = await fetch(`/api/editor/projects/${project.id}`, { method: "DELETE" });
        if (!res.ok) throw new Error("Could not delete the project");
        setProjects((current) => current.filter((item) => item.id !== project.id));
        deleteLocalProject(project.id);
        setLocalProjects(listLocalProjects());
      } else {
        deleteLocalProject(project.id);
        setLocalProjects(listLocalProjects());
      }
      void deleteProjectMedia(project.id).catch(() => undefined);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not delete the project");
    } finally {
      setBusy(null);
    }
  }

  async function commitRename(project: ProjectSummary) {
    const nextName = renameValue.trim();
    if (!nextName) {
      setRenaming(null);
      return;
    }
    if (signedIn && !project.local) {
      const res = await fetch(`/api/editor/projects/${project.id}`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: nextName }),
      });
      if (res.ok) {
        setProjects((current) => current.map((item) => (item.id === project.id ? { ...item, name: nextName } : item)));
      }
    } else {
      renameLocalProject(project.id, nextName);
      setLocalProjects(listLocalProjects());
    }
    setRenaming(null);
  }

  async function projectForTemplate(project: ProjectSummary): Promise<Project | null> {
    if (signedIn && !project.local) {
      const res = await fetch(`/api/editor/projects/${project.id}`);
      if (!res.ok) throw new Error("Could not read this project to export it.");
      const payload = (await res.json()) as { data: Project };
      return payload.data;
    }
    return readLocalProject(project.id);
  }

  async function exportTemplate(project: ProjectSummary) {
    setTemplateBusy(project.id);
    setError(null);
    setNotice(null);
    try {
      const source = await projectForTemplate(project);
      if (!source) throw new Error("The project data could not be read.");
      downloadJson(templateEnvelope(source, project.name), `${slugify(project.name)}.miraveil.json`);
      setNotice(
        `${project.name} was exported as a template. Text clips, tracks and format are included; media stays on this device.`,
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not export the template.");
    } finally {
      setTemplateBusy(null);
    }
  }

  async function importTemplate(file: File) {
    setTemplateBusy("import");
    setError(null);
    setNotice(null);
    try {
      if (file.size > 2_000_000) throw new Error("That template is larger than the 2 MB limit.");
      const text = await file.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new Error("That file is not valid JSON.");
      }
      const project = projectFromTemplateFile(parsed, file.name);
      if (!project) throw new Error("That JSON is not a Miraveil template or project file.");

      if (!signedIn) {
        project.id = `local-${crypto.randomUUID().slice(0, 8)}`;
        project.updatedAt = new Date().toISOString();
        saveLocalProject(project, null);
        router.push(`/editor/${project.id}`);
        return;
      }
      const res = await fetch("/api/editor/projects", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: project.name, data: project }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Could not import the template.");
      const payload = (await res.json()) as { project: ProjectSummary };
      setProjects((current) => [{ ...payload.project, thumb: null }, ...current]);
      router.push(`/editor/${payload.project.id}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not import the template.");
    } finally {
      setTemplateBusy(null);
    }
  }

  return (
    <div className="pb-10">
      <header className="relative overflow-hidden pt-4 pb-8">
        <div className="pointer-events-none absolute -top-24 right-0 h-72 w-72 rounded-full opacity-20 blur-[90px]" style={{ background: "var(--t-accent)" }} />
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow flex items-center gap-2">
              <Scissors size={13} /> Miraveil editor
            </p>
            <h1 className="display mt-3 text-4xl sm:text-5xl">
              The cut room<span className="serif" style={{ color: "var(--t-accent-2)" }}>.</span>
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#9999ae]">
              Multi-track canvas editing, keyframes, speed ramps, titles and real recorded export — in the browser.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {signedIn ? (
              <span className="chip chip-accent">
                <Clapperboard size={12} /> Projects synced to your account
              </span>
            ) : (
              <span className="chip">
                <Lock size={12} /> Guest mode · projects save on this device
              </span>
            )}
          </div>
        </div>
      </header>

      <section className="grid gap-4 lg:grid-cols-[1.15fr_1fr]">
        <div className="glass glow-ring rounded-2xl p-5 sm:p-6">
          <p className="eyebrow">New project</p>
          <label className="mt-4 block" htmlFor="project-name">
            Project name
          </label>
          <input
            id="project-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={80}
            className="input mt-2"
            placeholder="Night drive edit"
          />
          <label className="mt-4 block" htmlFor="project-template">
            Start from
          </label>
          <select
            id="project-template"
            className="input mt-2"
            value={template}
            onChange={(event) => setTemplate(event.target.value)}
          >
            <option value="">Blank timeline</option>
            {TEMPLATES.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
          <p className="mt-2 text-[0.72rem] leading-relaxed text-[#8b8b9e]">
            {TEMPLATES.find((item) => item.id === template)?.description ?? "An empty 1920 × 1080 timeline with four tracks."}
          </p>
          {!signedIn && (
            <p className="mt-3 rounded-lg border border-white/10 bg-white/[0.03] p-2.5 text-[0.72rem] text-[#a6a6b8]">
              Guest projects stay on this device. <Link href="/login" className="underline">Sign in</Link> to sync them to your account later.
            </p>
          )}
          {error && <p className="mt-3 text-[0.75rem] text-rose-300">{error}</p>}
          <button className="btn btn-primary mt-5 w-full" onClick={createProject} disabled={busy === "create"}>
            {busy === "create" ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />}
            Create project
          </button>
        </div>

        <div className="panel p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <p className="eyebrow">Templates</p>
            <button
              className="btn btn-sm !px-2"
              onClick={() => importRef.current?.click()}
              disabled={templateBusy === "import"}
              title="Import a Miraveil template or project JSON"
            >
              {templateBusy === "import" ? <Loader2 size={12} className="animate-spin" /> : <FileUp size={12} />} Import JSON
            </button>
            <input
              ref={importRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void importTemplate(file);
                event.target.value = "";
              }}
            />
          </div>
          <div className="mt-4 grid gap-2.5">
            {TEMPLATES.map((item) => (
              <button
                key={item.id}
                onClick={() => {
                  setTemplate(item.id);
                  if (name === "Untitled edit") setName(item.name);
                }}
                className={`flex items-start gap-3 rounded-xl border p-3 text-left transition-colors ${
                  template === item.id ? "border-white/25 bg-white/[0.06]" : "border-white/[0.07] hover:border-white/15"
                }`}
              >
                <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg" style={{ background: "color-mix(in srgb, var(--t-accent) 20%, transparent)" }}>
                  <Sparkles size={15} />
                </span>
                <span className="min-w-0">
                  <span className="block text-[0.82rem] font-medium">{item.name}</span>
                  <span className="mt-0.5 block text-[0.7rem] leading-relaxed text-[#8b8b9e]">{item.description}</span>
                </span>
                <span className="ml-auto shrink-0 text-[0.65rem] text-[#6d6e82]">{item.width}×{item.height}</span>
              </button>
            ))}
          </div>
          <p className="mt-4 text-[0.7rem] leading-relaxed text-[#707185]">
            Templates are real starter timelines. They contain titles you can edit, not finished videos. Use the download icon on any
            project to save its text clips and layout as a template, then import it here or on another device.
          </p>
          {notice && (
            <p className="mt-3 rounded-lg border border-white/10 bg-white/[0.03] p-2.5 text-[0.7rem] leading-relaxed text-[#b9b9c9]">
              {notice}
            </p>
          )}
        </div>
      </section>

      <section className="mt-10">
        <div className="section-head">
          <h2>Your projects</h2>
          <span className="text-[0.72rem] text-[#7c7d90]">{allProjects.length} saved</span>
        </div>

        {allProjects.length === 0 ? (
          <div className="panel flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
            <div className="grid h-14 w-14 place-items-center rounded-2xl border border-white/10 bg-white/[0.03]">
              <FolderOpen size={22} className="text-[#8b8b9e]" />
            </div>
            <p className="text-sm text-[#b9b9c9]">No projects yet.</p>
            <p className="max-w-sm text-[0.78rem] leading-relaxed text-[#7c7d90]">
              Create one above. Import a video, image or audio file, then cut it on the timeline.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {allProjects.map((project) => (
              <article key={project.id} className="group overflow-hidden rounded-2xl border border-white/[0.07] bg-[#0c0d14] transition-colors hover:border-white/20">
                <Link href={`/editor/${project.id}`} className="relative block aspect-video overflow-hidden bg-[#080910]">
                  {project.thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={project.thumb} alt="" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
                  ) : (
                    <div className="flex h-full items-center justify-center" style={{ background: "radial-gradient(circle at 30% 20%, color-mix(in srgb, var(--t-accent) 22%, transparent), transparent 60%), #080910" }}>
                      <Scissors size={26} className="text-white/20" />
                    </div>
                  )}
                  <span className="absolute left-3 top-3 rounded-full bg-black/55 px-2 py-1 text-[0.62rem] backdrop-blur">
                    {project.local ? "On this device" : "Synced"}
                  </span>
                </Link>
                <div className="p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      {renaming === project.id ? (
                        <input
                          autoFocus
                          value={renameValue}
                          onChange={(event) => setRenameValue(event.target.value)}
                          onBlur={() => commitRename(project)}
                          onKeyDown={(event) => {
                            if (event.key === "Enter") void commitRename(project);
                            if (event.key === "Escape") setRenaming(null);
                          }}
                          className="input h-8 py-1 text-[0.82rem]"
                        />
                      ) : (
                        <Link href={`/editor/${project.id}`} className="block truncate text-[0.86rem] font-medium hover:underline">
                          {project.name}
                        </Link>
                      )}
                      <p className="mt-1 flex items-center gap-1.5 text-[0.68rem] text-[#7c7d90]">
                        <Clock3 size={11} /> <span suppressHydrationWarning>{ago(project.updatedAt)}</span>
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center gap-1">
                    <Link href={`/editor/${project.id}`} className="btn btn-sm flex-1">
                      Open <ArrowRight size={12} />
                    </Link>
                    <button
                      className="icon-btn h-8 w-8"
                      aria-label="Rename project"
                      onClick={() => {
                        setRenaming(project.id);
                        setRenameValue(project.name);
                      }}
                    >
                      <Clapperboard size={13} />
                    </button>
                    <button className="icon-btn h-8 w-8" aria-label="Duplicate project" onClick={() => duplicate(project)} disabled={busy === `duplicate-${project.id}`}>
                      {busy === `duplicate-${project.id}` ? <Loader2 size={13} className="animate-spin" /> : <Copy size={13} />}
                    </button>
                    <button
                      className="icon-btn h-8 w-8"
                      aria-label="Export project as a template"
                      title="Export text clips and layout as a template"
                      onClick={() => void exportTemplate(project)}
                      disabled={templateBusy === project.id}
                    >
                      {templateBusy === project.id ? <Loader2 size={13} className="animate-spin" /> : <FileDown size={13} />}
                    </button>
                    <button className="icon-btn h-8 w-8" aria-label="Delete project" onClick={() => remove(project)} disabled={busy === `delete-${project.id}`}>
                      {busy === `delete-${project.id}` ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="mt-10 grid gap-3 sm:grid-cols-3">
        {[
          { title: "Real export", body: "Canvas frames and a mixed audio track are recorded to a real file. No fake progress." },
          { title: "Reopen safely", body: "Projects autosave to your account, with a local recovery copy in this browser." },
          { title: "Honest limits", body: "Speed ramps use frame blending, not optical flow. The export panel says so." },
        ].map((item) => (
          <div key={item.title} className="panel p-4">
            <p className="text-[0.8rem] font-medium">{item.title}</p>
            <p className="mt-1.5 text-[0.72rem] leading-relaxed text-[#8b8b9e]">{item.body}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
