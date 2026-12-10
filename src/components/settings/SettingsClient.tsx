"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { strToU8, zipSync } from "fflate";
import {
  Bell,
  Check,
  ChevronRight,
  Download,
  Image as ImageIcon,
  Laptop,
  Loader2,
  LogOut,
  Monitor,
  Palette,
  Play,
  Shield,
  Trash2,
  Upload,
  UserRound,
} from "lucide-react";
import { THEME_PRESETS, useTheme } from "@/components/Providers";
import { uploadFile } from "@/lib/client-upload";
import type { PublicUser } from "@/lib/types";

type Still = { id: string; title: string; thumb_url: string | null };
type Live = { id: string; title: string; thumb_url: string | null; video_url: string | null };
type Growth = { count: number; milestone: number; phase: string };

const TABS = [
  { key: "appearance", label: "Appearance", icon: Palette },
  { key: "account", label: "Account", icon: UserRound },
  { key: "privacy", label: "Privacy & data", icon: Shield },
] as const;

function hexToDword(hex: string): number {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return ((0xff << 24) | (b << 16) | (g << 8) | r) >>> 0;
}

function psScript(ext: string, accent: string) {
  return [
    "# Miraveil PC theme — run this file on Windows.",
    "$ErrorActionPreference = 'Stop'",
    "$here = Split-Path -Parent $MyInvocation.MyCommand.Path",
    `$wallpaper = Join-Path $here 'wallpaper.${ext}'`,
    "if (-not (Test-Path $wallpaper)) { throw 'wallpaper file is missing from the folder' }",
    "Add-Type -TypeDefinition @\"",
    "using System.Runtime.InteropServices;",
    "public class MiraveilWallpaper {",
    "  [DllImport(\"user32.dll\", SetLastError = true, CharSet = CharSet.Auto)]",
    "  public static extern int SystemParametersInfo(int uAction, int uParam, string lpvParam, int fuWinIni);",
    "}",
    "\"@",
    "[MiraveilWallpaper]::SystemParametersInfo(20, 0, $wallpaper, 3) | Out-Null",
    `Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\DWM' -Name AccentColor -Value ${hexToDword(accent)} -Type DWord`,
    "Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\DWM' -Name ColorPrevalence -Value 1 -Type DWord",
    "Write-Host 'Wallpaper applied. The Windows accent colour appears after the next sign-in.'",
    "Write-Host 'This script only changes your wallpaper and accent colour. It installs nothing.'",
  ].join("\r\n");
}

export default function SettingsClient({
  user,
  stills,
  live,
  own,
  growth,
}: {
  user: PublicUser | null;
  stills: Still[];
  live: Live[];
  own: { id: string; title: string; kind: string; thumb_url: string | null }[];
  growth: Growth;
}) {
  const router = useRouter();
  const { theme, setTheme, setPreset, reset } = useTheme();
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("appearance");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [custom, setCustom] = useState({ accent: theme.accent, accent2: theme.accent2, bg: theme.bg });
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteMode, setDeleteMode] = useState(false);

  function message(text: string) {
    setNotice(text);
    setTimeout(() => setNotice(null), 5000);
  }

  function applyCustom() {
    setTheme({
      id: "custom",
      name: "Custom",
      accent: custom.accent,
      accent2: custom.accent2,
      bg: custom.bg,
      wallpaper: theme.wallpaper,
      wallpaperKind: theme.wallpaperKind,
      opacity: theme.opacity,
    });
    message("Custom colours applied and saved.");
  }

  async function upload(file: File | null) {
    if (!file || !user) {
      if (!user) message("Sign in to upload a theme background.");
      return;
    }
    const video = file.type.startsWith("video/");
    if (file.size > (video ? 8 : 2) * 1024 * 1024) {
      message(video ? "Videos up to 8 MB." : "Images up to 2 MB.");
      return;
    }
    setBusy(true);
    try {
      const image = file.type.startsWith("image/");
      const res = await uploadFile(image ? "/api/theme/upload" : "/api/wallpapers/upload", file);
      const json = (await res.json().catch(() => ({}))) as {
        url?: string;
        kind?: string;
        item?: { kind?: string; thumb?: string | null; video?: string | null };
        error?: string;
      };
      const url = image ? json.url : json.item?.kind === "live" ? json.item.video : json.item?.thumb;
      if (!res.ok || !url) {
        message(json.error ?? "The upload failed.");
        return;
      }
      setTheme({ ...theme, wallpaper: url, wallpaperKind: image ? "image" : "video" });
      message(image ? "Theme image applied and saved to your account." : "Live wallpaper uploaded and applied.");
    } catch {
      message("Network error during upload.");
    } finally {
      setBusy(false);
    }
  }

  async function exportPcPack() {
    if (!theme.wallpaper) {
      message("Choose a wallpaper first. Then the PC pack can include it.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(theme.wallpaper);
      if (!res.ok) throw new Error("Could not read the wallpaper file.");
      const buffer = new Uint8Array(await res.arrayBuffer());
      const fromUrl = (() => {
        try {
          const parsed = new URL(theme.wallpaper, window.location.origin);
          return parsed.searchParams.get("ext")?.replace(/[^a-z0-9]/gi, "") ?? "";
        } catch {
          return "";
        }
      })();
      const fromPath = theme.wallpaper.split("?")[0].split(".").pop()?.replace(/[^a-z0-9]/gi, "") ?? "";
      const ext = fromUrl || fromPath || (theme.wallpaperKind === "video" ? "mp4" : "jpg");
      const entries: Record<string, Uint8Array> = {
        [`wallpaper.${ext}`]: buffer,
        "apply-wallpaper.ps1": strToU8(psScript(ext, theme.accent)),
        "README.txt": strToU8(
          [
            "Miraveil PC theme pack",
            "",
            "1. Unzip this folder.",
            "2. Right-click apply-wallpaper.ps1 and choose 'Run with PowerShell'.",
            "   If Windows blocks it, open PowerShell in this folder and run:",
            "   powershell -ExecutionPolicy Bypass -File .\\apply-wallpaper.ps1",
            "3. The wallpaper applies immediately. The accent colour applies after the next sign-in.",
            "",
            "This pack changes your desktop wallpaper and Windows accent colour only.",
            "It does not install software, change system security settings or restart apps.",
            "The live wallpaper is supported on Windows through Lively Wallpaper: https://github.com/rocksdanister/lively",
          ].join("\r\n"),
        ),
        "theme.json": strToU8(JSON.stringify({ name: theme.name, accent: theme.accent, accent2: theme.accent2, bg: theme.bg, wallpaper: `wallpaper.${ext}` }, null, 2)),
      };
      const zip = zipSync(entries, { level: 0 });
      const blob = new Blob([zip as unknown as BlobPart], { type: "application/zip" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "miraveil-pc-theme.zip";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 8000);
      message("PC theme pack exported. Run the included PowerShell file to apply it.");
    } catch (error) {
      message(error instanceof Error ? error.message : "The PC pack could not be built.");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  }

  async function deleteAccount() {
    if (!deletePassword) {
      message("Enter your password to delete the account.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/account", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password: deletePassword }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        message(data.error ?? "The account could not be deleted.");
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      message("Network error.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="pb-10">
      <header className="pt-6 sm:pt-9">
        <p className="eyebrow flex items-center gap-2"><Palette size={12} /> Settings</p>
        <h1 className="display mt-3 text-[clamp(2.3rem,6vw,4.4rem)]">
          Make the night
          <span className="serif text-gradient"> yours.</span>
        </h1>
        <p className="mt-3 max-w-xl text-[0.8rem] leading-relaxed text-[#8b8b9e]">
          Change the Miraveil home screen theme and build a matching Windows PC pack. Every feature is free while the
          platform grows to {growth.milestone.toLocaleString("en-GB")} members.
        </p>
      </header>

      <nav className="mt-6 flex flex-wrap gap-1.5">
        {TABS.map((item) => {
          const Icon = item.icon;
          return (
            <button key={item.key} onClick={() => setTab(item.key)} className={`chip ${tab === item.key ? "chip-accent" : ""}`}>
              <Icon size={11} /> {item.label}
            </button>
          );
        })}
        <Link href="/settings/notifications" className="chip hover:border-white/25">
          <Bell size={11} /> Notifications <ChevronRight size={11} className="text-[#61627a]" />
        </Link>
      </nav>

      {notice && <p className="mt-4 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-[0.74rem] text-[#c9c9d8]">{notice}</p>}

      {tab === "appearance" && (
        <div className="mt-6 grid gap-4 lg:grid-cols-[1.2fr_1fr]">
          <section className="panel p-5">
            <p className="eyebrow">Home screen theme</p>
            <h2 className="display mt-1 text-2xl">Colour the interface</h2>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {THEME_PRESETS.map((preset) => {
                const active = theme.id === preset.id;
                return (
                  <button
                    key={preset.id}
                    onClick={() => setPreset(preset.id)}
                    className="group rounded-xl border p-2.5 text-left transition-colors"
                    style={{
                      borderColor: active ? preset.accent : "rgba(255,255,255,0.08)",
                      background: active ? `linear-gradient(140deg, ${preset.accent}22, transparent)` : "rgba(255,255,255,0.02)",
                    }}
                  >
                    <span className="flex gap-1">
                      <span className="h-4 w-4 rounded-full" style={{ background: preset.accent }} />
                      <span className="h-4 w-4 rounded-full" style={{ background: preset.accent2 }} />
                    </span>
                    <span className="mt-2 block text-[0.7rem]">{preset.name}</span>
                    {active && <Check size={11} className="mt-1" />}
                  </button>
                );
              })}
            </div>

            <div className="mt-5 grid gap-2 sm:grid-cols-3">
              {(["accent", "accent2", "bg"] as const).map((key) => (
                <label key={key} className="text-[0.68rem]">
                  {key === "bg" ? "Background" : key === "accent" ? "Accent" : "Accent 2"}
                  <span className="mt-1 flex items-center gap-2 rounded-lg border border-white/10 bg-black/20 p-1.5">
                    <input
                      type="color"
                      value={custom[key]}
                      onChange={(event) => setCustom((prev) => ({ ...prev, [key]: event.target.value }))}
                      className="h-7 w-9 cursor-pointer rounded border-0 bg-transparent"
                      aria-label={`Choose ${key}`}
                    />
                    <input
                      value={custom[key]}
                      onChange={(event) => setCustom((prev) => ({ ...prev, [key]: event.target.value }))}
                      className="w-full bg-transparent text-[0.66rem] outline-none"
                    />
                  </span>
                </label>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button className="btn btn-sm" onClick={applyCustom}>Apply custom colours</button>
              <button className="btn btn-ghost btn-sm" onClick={() => { reset(); message("Theme reset."); }}>Reset</button>
            </div>
          </section>

          <section className="panel p-5">
            <p className="eyebrow">Theme and wallpaper</p>
            <h2 className="display mt-1 text-2xl">Set the scene</h2>
            <p className="mt-1 text-[0.68rem] text-[#8b8b9e]">Upload a still as your account theme, or a short video as a live wallpaper.</p>
            <div className="mt-4 grid grid-cols-3 gap-2">
              {stills.map((still) => (
                <button
                  key={still.id}
                  onClick={() => {
                    if (still.thumb_url) {
                      setTheme({ ...theme, wallpaper: still.thumb_url, wallpaperKind: "image" });
                      message(`Background set to ${still.title}.`);
                    }
                  }}
                  className="relative aspect-[4/3] overflow-hidden rounded-lg border transition-colors"
                  style={{ borderColor: theme.wallpaper === still.thumb_url ? "var(--t-accent)" : "rgba(255,255,255,0.08)" }}
                  title={still.title}
                >
                  {still.thumb_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={still.thumb_url} alt={still.title} loading="lazy" className="h-full w-full object-cover" />
                  )}
                </button>
              ))}
              {own.map((item) => (
                <button
                  key={item.id}
                  onClick={() => {
                    if (item.thumb_url) {
                      setTheme({ ...theme, wallpaper: item.thumb_url, wallpaperKind: item.kind === "live" ? "video" : "image" });
                      message("Your upload is now the background.");
                    }
                  }}
                  className="relative aspect-[4/3] overflow-hidden rounded-lg border border-white/10"
                  title={item.title}
                >
                  {item.thumb_url &&
                    (item.kind === "live" ? (
                      <video src={item.thumb_url} muted loop playsInline preload="metadata" className="h-full w-full object-cover" />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={item.thumb_url} alt={item.title} loading="lazy" className="h-full w-full object-cover" />
                    ))}
                </button>
              ))}
            </div>

            {live.length > 0 && (
              <div className="mt-4">
                <p className="flex items-center gap-1.5 text-[0.66rem] uppercase tracking-[0.14em] text-[#8b8b9e]">
                  <Play size={10} /> Live wallpapers
                </p>
                <div className="mt-2 grid grid-cols-4 gap-2">
                  {live.map((item) => (
                    <button
                      key={item.id}
                      onClick={() => {
                        if (!item.video_url || !/^(https?:\/\/|\/)/i.test(item.video_url)) {
                          message("This live wallpaper has no playable video yet.");
                          return;
                        }
                        setTheme({ ...theme, wallpaper: item.video_url, wallpaperKind: "video" });
                        message(`${item.title} is now your live background.`);
                      }}
                      className="relative aspect-[3/4] overflow-hidden rounded-lg border transition-colors"
                      style={{ borderColor: theme.wallpaper === item.video_url ? "var(--t-accent)" : "rgba(255,255,255,0.08)" }}
                      title={item.title}
                    >
                      {item.thumb_url && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={item.thumb_url} alt={item.title} loading="lazy" className="h-full w-full object-cover" />
                      )}
                      <span className="absolute bottom-1 left-1 rounded bg-black/70 px-1.5 py-0.5 text-[0.52rem] uppercase tracking-wider text-white/80">
                        Live
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-3 flex flex-wrap gap-2">
              <label className="btn btn-sm cursor-pointer">
                {busy ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />} Upload theme image or live wallpaper
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime"
                  className="sr-only"
                  onChange={(event) => void upload(event.target.files?.[0] ?? null)}
                />
              </label>
              <button
                className="btn btn-sm"
                onClick={() => {
                  setTheme({ ...theme, wallpaper: null, wallpaperKind: null });
                  message("Background cleared. The ambient gradient is back.");
                }}
              >
                Clear
              </button>
            </div>

            <p className="mt-2 text-[0.66rem] text-[#61627a]">Images up to 2 MB · live videos up to 8 MB. Files are stored in the Miraveil database.</p>

            <label className="mt-4 block">
              <span className="flex items-center justify-between text-[0.68rem]">
                Background strength
                <span>{Math.round((theme.opacity ?? 0.28) * 100)}%</span>
              </span>
              <input
                type="range"
                min={0}
                max={0.85}
                step={0.01}
                value={theme.opacity ?? 0.28}
                onChange={(event) => setTheme({ ...theme, opacity: Number(event.target.value) })}
                className="mt-2 w-full"
              />
            </label>
          </section>

          <section className="panel p-5 lg:col-span-2">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="eyebrow flex items-center gap-2"><Monitor size={12} /> PC theme pack</p>
                <h2 className="display mt-1 text-2xl">Carry it to Windows</h2>
                <p className="mt-2 max-w-2xl text-[0.76rem] leading-relaxed text-[#8b8b9e]">
                  Export the current wallpaper, a PowerShell script for the desktop and the accent colour. Miraveil does not
                  change your system settings for you. You run the script, so nothing happens without your consent.
                </p>
              </div>
              <button className="btn btn-primary" onClick={exportPcPack} disabled={busy}>
                {busy ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />} Export PC pack
              </button>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-3 text-[0.68rem] text-[#8b8b9e]">
              <div className="flex items-center gap-2 rounded-lg border border-white/[0.07] p-2.5"><ImageIcon size={12} /> Wallpaper file</div>
              <div className="flex items-center gap-2 rounded-lg border border-white/[0.07] p-2.5"><Laptop size={12} /> PowerShell apply script</div>
              <div className="flex items-center gap-2 rounded-lg border border-white/[0.07] p-2.5"><Palette size={12} /> Accent colour</div>
            </div>
            <p className="mt-3 text-[0.66rem] text-[#61627a]">
              Live wallpaper on Windows needs the open-source <a href="https://github.com/rocksdanister/lively" target="_blank" rel="noopener noreferrer" className="underline">Lively Wallpaper</a> app.
              Export your own live upload as a playlist on <Link href="/wallpapers/live" className="underline">Live Wallpapers</Link>.
            </p>
          </section>
        </div>
      )}

      {tab === "account" && (
        <div className="mt-6 grid gap-4 lg:grid-cols-[1.1fr_1fr]">
          {user ? (
            <>
              <section className="panel p-5">
                <p className="eyebrow">Signed in</p>
                <div className="mt-3 flex items-center gap-3">
                  <div className="grid h-12 w-12 place-items-center rounded-full bg-[linear-gradient(135deg,var(--t-accent),var(--t-accent-2))] text-lg font-semibold text-black">
                    {user.displayName.slice(0, 1).toUpperCase()}
                  </div>
                  <div>
                    <p className="text-[0.95rem] font-medium">{user.displayName}</p>
                    <p className="text-[0.7rem] text-[#8b8b9e]">@{user.handle} · {user.plan === "premium" ? "Premium" : "Free during growth"}</p>
                  </div>
                  <Link href={`/u/${user.handle}`} className="btn btn-sm ml-auto">Profile</Link>
                </div>
                <div className="mt-5 grid grid-cols-2 gap-2">
                  <div className="rounded-xl border border-white/[0.07] p-3">
                    <p className="text-[0.62rem] text-[#71728a]">Points</p>
                    <p className="display mt-1 text-2xl">{user.points}</p>
                  </div>
                  <div className="rounded-xl border border-white/[0.07] p-3">
                    <p className="text-[0.62rem] text-[#71728a]">Members</p>
                    <p className="display mt-1 text-2xl">{growth.count.toLocaleString("en-GB")}</p>
                  </div>
                </div>
                <div className="mt-5 flex flex-wrap gap-2">
                  <button className="btn" onClick={signOut}><LogOut size={13} /> Sign out</button>
                  <a className="btn" href="/api/account/export"><Download size={13} /> Export my data</a>
                  <Link href="/pricing" className="btn btn-ghost">Plan details</Link>
                </div>
              </section>

              <section className="panel p-5">
                <p className="eyebrow text-[#fca5a5]">Danger zone</p>
                <h2 className="display mt-1 text-2xl">Delete this account</h2>
                <p className="mt-2 text-[0.75rem] leading-relaxed text-[#8b8b9e]">
                  This removes your profile, sessions, posts, messages, list, progress, projects, themes and uploaded wallpaper
                  records. It cannot be undone. Type your password to confirm.
                </p>
                {!deleteMode ? (
                  <button className="btn btn-sm mt-3 border-[#f87171]/30 text-[#fca5a5]" onClick={() => setDeleteMode(true)}>
                    <Trash2 size={12} /> Delete account
                  </button>
                ) : (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <input
                      type="password"
                      className="input max-w-[220px]"
                      placeholder="Your password"
                      value={deletePassword}
                      onChange={(event) => setDeletePassword(event.target.value)}
                    />
                    <button className="btn btn-sm border-[#f87171]/40 text-[#fca5a5]" onClick={deleteAccount} disabled={busy}>
                      {busy ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />} Confirm delete
                    </button>
                    <button className="btn btn-sm" onClick={() => { setDeleteMode(false); setDeletePassword(""); }}>Cancel</button>
                  </div>
                )}
              </section>
            </>
          ) : (
            <section className="panel p-6 lg:col-span-2">
              <p className="eyebrow">Guest session</p>
              <h2 className="display mt-1 text-2xl">Sign in to keep your world</h2>
              <p className="mt-2 max-w-lg text-[0.78rem] leading-relaxed text-[#8b8b9e]">
                Themes save in this browser for guests. An account adds cross-device watch progress, editor projects, a public
                profile and community rewards.
              </p>
              <div className="mt-4 flex gap-2">
                <Link href="/login?next=/settings" className="btn btn-primary">Sign in</Link>
                <Link href="/signup" className="btn">Create an account</Link>
              </div>
            </section>
          )}
        </div>
      )}

      {tab === "privacy" && (
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <section className="panel p-5">
            <p className="eyebrow">What Miraveil stores</p>
            <ul className="mt-3 space-y-2 text-[0.76rem] leading-relaxed text-[#a6a6b8]">
              <li>· Account: email, handle, display name, scrypt password hash, plan, points.</li>
              <li>· Activity you create: list, scores, watch progress, reading progress, posts, comments, messages, projects, themes.</li>
              <li>· Uploads and generated images stored on this server.</li>
              <li>· AI connection settings and an encrypted API key. The key is never returned to the browser.</li>
              <li>· No advertising trackers. No third-party analytics script in this build.</li>
            </ul>
          </section>
          <section className="panel p-5">
            <p className="eyebrow">Your controls</p>
            <div className="mt-3 space-y-2 text-[0.76rem] text-[#a6a6b8]">
              <p>· Export every record tied to your account as JSON.</p>
              <p>· Delete the account and its related records.</p>
              <p>· Set your profile to private from your profile page.</p>
              <p>· Block and report people from their profile or a message.</p>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {user ? (
                <>
                  <a href="/api/account/export" className="btn btn-sm"><Download size={12} /> Export data</a>
                  <Link href={`/u/${user.handle}`} className="btn btn-sm">Privacy on profile</Link>
                </>
              ) : (
                <Link href="/login?next=/settings" className="btn btn-sm">Sign in to manage data</Link>
              )}
            </div>
          </section>
          <section className="panel p-5 lg:col-span-2">
            <p className="eyebrow">Limits worth knowing</p>
            <p className="mt-2 text-[0.76rem] leading-relaxed text-[#8b8b9e]">
              Accounts, sessions, posts, messages, the member counter and uploaded files are stored in hosted Postgres. If
              S3 keys are configured, new files go to S3 instead; no external key is needed for uploads. AI API keys are encrypted at rest,
              but the server operator can still access the application secret. Do not connect an endpoint you do not trust.
            </p>
          </section>
        </div>
      )}
    </div>
  );
}
