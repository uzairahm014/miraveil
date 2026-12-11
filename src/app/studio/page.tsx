import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Clapperboard,
  Coins,
  Film,
  Image as ImageIcon,
  LibraryBig,
  Radio,
  Scissors,
  Sparkles,
  Upload,
  Users,
} from "lucide-react";
import { all, get } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Creator Studio", description: "Your projects, uploads, posts and rewards in one place." };

export default async function StudioPage() {
  const user = await getSessionUser();

  let stats: { projects: number; uploads: number; posts: number; followers: number } | null = null;
  let projects: { id: string; name: string; updated_at: string }[] = [];
  let posts: { id: string; title: string | null; body: string; created_at: string }[] = [];
  let ledger: { kind: string; points: number; note: string | null; created_at: string }[] = [];

  if (user) {
    const [projectCount, uploadCount, postCount, followerCount, projectRows, postRows, ledgerRows] =
      await Promise.all([
        get<{ c: number }>("SELECT COUNT(*) AS c FROM editor_projects WHERE user_id = ?", user.id),
        get<{ c: number }>("SELECT COUNT(*) AS c FROM wallpapers WHERE uploaded_by = ?", user.id),
        get<{ c: number }>("SELECT COUNT(*) AS c FROM posts WHERE user_id = ?", user.id),
        get<{ c: number }>("SELECT COUNT(*) AS c FROM follows WHERE following_id = ?", user.id),
        all<{ id: string; name: string; updated_at: string }>(
          "SELECT id, name, updated_at FROM editor_projects WHERE user_id = ? ORDER BY updated_at DESC LIMIT 5",
          user.id,
        ),
        all<{ id: string; title: string | null; body: string; created_at: string }>(
          "SELECT id, title, body, created_at FROM posts WHERE user_id = ? ORDER BY created_at DESC LIMIT 4",
          user.id,
        ),
        all<{ kind: string; points: number; note: string | null; created_at: string }>(
          "SELECT kind, points, note, created_at FROM points_ledger WHERE user_id = ? ORDER BY created_at DESC LIMIT 8",
          user.id,
        ),
      ]);
    stats = {
      projects: Number(projectCount?.c ?? 0),
      uploads: Number(uploadCount?.c ?? 0),
      posts: Number(postCount?.c ?? 0),
      followers: Number(followerCount?.c ?? 0),
    };
    projects = projectRows;
    posts = postRows;
    ledger = ledgerRows;
  }

  return (
    <div className="pb-10">
      <header className="pt-6 sm:pt-9">
        <p className="eyebrow flex items-center gap-2"><Radio size={12} /> Creator Studio</p>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
          <h1 className="display text-[clamp(2.3rem,6vw,4.4rem)]">
            Make the night
            <span className="serif text-gradient"> louder.</span>
          </h1>
          {user ? (
            <div className="flex flex-wrap gap-2">
              <span className="chip chip-accent">{user.points} points</span>
              <Link href={`/u/${user.handle}`} className="btn btn-sm">View profile</Link>
            </div>
          ) : (
            <Link href="/login?next=/studio" className="btn btn-primary btn-sm">Sign in to create</Link>
          )}
        </div>
        <p className="mt-3 max-w-2xl text-[0.8rem] leading-relaxed text-[#8b8b9e]">
          Your editing projects, wallpaper uploads, community posts and the points you earned from real engagement. Everything
          here is free while Miraveil grows.
        </p>
      </header>

      {user && stats ? (
        <section className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {[
            { label: "Editor projects", value: stats.projects, icon: Scissors, href: "/editor" },
            { label: "Wallpaper uploads", value: stats.uploads, icon: ImageIcon, href: "/wallpapers" },
            { label: "Posts", value: stats.posts, icon: Users, href: "/community" },
            { label: "Followers", value: stats.followers, icon: Users, href: `/u/${user.handle}` },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Link key={item.label} href={item.href} className="panel p-4 transition-colors hover:border-white/20">
                <Icon size={14} className="text-[color:var(--t-accent-2)]" />
                <p className="display mt-2 text-3xl">{item.value}</p>
                <p className="text-[0.65rem] text-[#8b8b9e]">{item.label}</p>
              </Link>
            );
          })}
        </section>
      ) : (
        <section className="panel mt-6 grid gap-4 p-5 sm:grid-cols-[1fr_auto] sm:items-center">
          <div>
            <p className="text-[0.85rem] font-medium">You can create without an account</p>
            <p className="mt-1 text-[0.74rem] leading-relaxed text-[#8b8b9e]">
              The editor stores guest projects in this browser. An account adds cloud project storage, uploads, posting and rewards.
            </p>
          </div>
          <Link href="/signup" className="btn btn-primary btn-sm">Create an account</Link>
        </section>
      )}

      <section className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { icon: Scissors, title: "Open the editor", body: "Multi-track timeline, keyframes and real export.", href: "/editor", cta: "Edit" },
          { icon: Upload, title: "Upload a wallpaper", body: "Your own MP4, MOV, JPEG, PNG or WebP.", href: "/wallpapers#upload", cta: "Upload" },
          { icon: Film, title: "Grab a clip", body: "Original transitions and overlays, free to download.", href: "/clips", cta: "Browse" },
          { icon: Sparkles, title: "Make a manga", body: "Create a series, upload or draw pages, then publish to the manga list.", href: "/studio/manga", cta: "Open" },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Link key={item.title} href={item.href} className="panel group p-4 transition-colors hover:border-white/20">
              <Icon size={16} className="text-[color:var(--t-accent-2)]" />
              <p className="mt-2.5 text-[0.85rem] font-medium">{item.title}</p>
              <p className="mt-1 text-[0.7rem] leading-relaxed text-[#8b8b9e]">{item.body}</p>
              <span className="mt-3 inline-flex items-center gap-1 text-[0.66rem] text-[#71728a] group-hover:text-white">
                {item.cta} <ArrowRight size={11} />
              </span>
            </Link>
          );
        })}
      </section>

      <div className="mt-8 grid gap-4 lg:grid-cols-[1.15fr_1fr]">
        <section className="panel p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="eyebrow">Editor projects</p>
              <h2 className="display mt-1 text-2xl">Recent cuts</h2>
            </div>
            <Link href="/editor" className="btn btn-sm"><Clapperboard size={12} /> Editor</Link>
          </div>
          {projects.length === 0 ? (
            <div className="mt-4 rounded-xl border border-white/[0.06] p-5 text-center">
              <Scissors size={17} className="mx-auto text-[#6f7083]" />
              <p className="mt-2 text-[0.78rem] text-[#8b8b9e]">No projects yet. Your first cut starts in the editor.</p>
              <Link href="/editor" className="btn btn-primary btn-sm mt-3">Start editing</Link>
            </div>
          ) : (
            <div className="mt-3 divide-y divide-white/[0.06]">
              {projects.map((project) => (
                <Link key={project.id} href={`/editor/${project.id}`} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="truncate text-[0.8rem]">{project.name}</span>
                  <span className="shrink-0 text-[0.62rem] text-[#61627a]">
                    {new Date(project.updated_at).toLocaleDateString("en-GB")}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="panel p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="eyebrow flex items-center gap-1.5"><Coins size={11} /> Reward ledger</p>
              <h2 className="display mt-1 text-2xl">Earned, not faked</h2>
            </div>
            {user && <span className="chip chip-accent">{user.points} pts</span>}
          </div>
          {!user ? (
            <p className="mt-3 text-[0.74rem] text-[#8b8b9e]">Sign in to see points from real posts, likes and followers.</p>
          ) : ledger.length === 0 ? (
            <p className="mt-3 text-[0.74rem] leading-relaxed text-[#8b8b9e]">
              No points yet. Publish a post, earn a follow or receive a genuine like. Self-likes and fake views never award points.
            </p>
          ) : (
            <div className="mt-3 space-y-1.5">
              {ledger.map((entry, index) => (
                <div key={`${entry.kind}-${entry.created_at}-${index}`} className="flex items-center justify-between gap-2 border-b border-white/[0.05] pb-1.5 text-[0.7rem] last:border-0">
                  <span className="truncate text-[#a6a6b8]">{entry.note || entry.kind}</span>
                  <span className="shrink-0 text-[#34d399]">+{entry.points}</span>
                </div>
              ))}
            </div>
          )}
          <Link href={`/u/${user?.handle ?? ""}`} className="mt-3 inline-flex text-[0.67rem] text-[color:var(--t-accent-2)] hover:underline">
            Full ledger on your profile
          </Link>
        </section>
      </div>

      <section className="panel mt-4 p-5">
        <div className="flex items-center justify-between">
          <div>
            <p className="eyebrow">Your posts</p>
            <h2 className="display mt-1 text-2xl">Published after dark</h2>
          </div>
          <Link href="/community" className="btn btn-sm"><Users size={12} /> Community</Link>
        </div>
        {posts.length === 0 ? (
          <p className="mt-3 text-[0.74rem] text-[#8b8b9e]">No posts yet. The community feed is where your edits and wallpapers travel.</p>
        ) : (
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {posts.map((post) => (
              <Link key={post.id} href={`/community?post=${post.id}`} className="rounded-xl border border-white/[0.06] p-3 hover:border-white/20">
                <p className="line-clamp-2 text-[0.78rem]">{post.title || post.body}</p>
                <p className="mt-1.5 text-[0.62rem] text-[#61627a]">{new Date(post.created_at).toLocaleDateString("en-GB")}</p>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="mt-4 grid gap-3 sm:grid-cols-3">
        <Link href="/library" className="panel p-4 hover:border-white/20">
          <LibraryBig size={15} className="text-[#8b8b9e]" />
          <p className="mt-2 text-[0.8rem] font-medium">Your library</p>
          <p className="mt-1 text-[0.68rem] text-[#71728a]">Lists, history and saved files.</p>
        </Link>
        <Link href="/ai" className="panel p-4 hover:border-white/20">
          <Sparkles size={15} className="text-[#8b8b9e]" />
          <p className="mt-2 text-[0.8rem] font-medium">AI Studio</p>
          <p className="mt-1 text-[0.68rem] text-[#71728a]">Connect a model, generate an image.</p>
        </Link>
        <Link href="/downloads" className="panel p-4 hover:border-white/20">
          <ArrowRight size={15} className="text-[#8b8b9e]" />
          <p className="mt-2 text-[0.8rem] font-medium">Downloads</p>
          <p className="mt-1 text-[0.68rem] text-[#71728a]">Batch ZIP for what you own.</p>
        </Link>
      </section>
    </div>
  );
}
