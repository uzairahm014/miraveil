"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  LockKeyhole,
  Mail,
  AtSign,
  UserRound,
  Sparkles,
  ShieldCheck,
  Play,
} from "lucide-react";

export default function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const params = useSearchParams();
  const requestedNext = params.get("next") || "/";
  // Only allow a same-origin path. A full URL here would be an open redirect.
  const next =
    requestedNext.startsWith("/") && !requestedNext.startsWith("//") && !requestedNext.includes("\\")
      ? requestedNext
      : "/";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [form, setForm] = useState({ email: "", password: "", handle: "", displayName: "" });

  function set(key: keyof typeof form, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      let ref = "";
      try {
        ref = window.localStorage.getItem("miraveil_ref") ?? "";
      } catch {
        ref = "";
      }
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...form, ref }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "That did not work. Try again.");
        return;
      }
      // A full navigation makes the server-rendered account theme and avatar load
      // immediately after sign-in instead of waiting for the next hard reload.
      window.location.assign(next);
    } catch {
      setError("Network error. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  const isLogin = mode === "login";

  return (
    <div className="auth-stage">
      <div className="auth-shell">
        {/* Visual panel (desktop) */}
        <div className="auth-visual hidden lg:block" aria-hidden>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/auth-hero.jpg" alt="" className="art" fetchPriority="high" />
          <div className="auth-visual-frame" />
          <div className="auth-visual-copy">
            <div className="flex items-center gap-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <span className="brand-tile">
                <img src="/brand/mark.svg" alt="" />
              </span>
              <span>
                <span className="wordmark block text-[0.7rem] text-white">Miraveil</span>
                <span className="mt-1 block text-[0.55rem] uppercase tracking-[0.22em] text-[#b9b9cc]">after dark</span>
              </span>
            </div>
            <h2 className="display mt-6 text-[clamp(2.6rem,4vw,3.8rem)] leading-[0.9]">
              Your world.
              <span className="serif block text-gradient">After dark.</span>
            </h2>
            <p className="mt-4 max-w-sm text-[0.84rem] leading-relaxed text-[#d0d0de]">
              Anime, manga, the editor, wallpapers, music, the neon city and your AI companion. One account opens all of
              it.
            </p>
            <div className="auth-feature-list mt-5">
              <span className="chip"><Play size={11} /> Anime</span>
              <span className="chip">Manga</span>
              <span className="chip"><Sparkles size={11} /> Editor</span>
              <span className="chip">Companion</span>
            </div>
          </div>
        </div>

        {/* Form column */}
        <div className="mx-auto w-full max-w-[440px]">
          {/* Compact hero (phone + tablet) */}
          <div className="relative mb-5 overflow-hidden rounded-[24px] border border-white/10 lg:hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/auth-hero.jpg" alt="" className="h-40 w-full object-cover object-[68%_30%] sm:h-48" />
            <div className="absolute inset-0 bg-[linear-gradient(to_top,rgba(4,4,10,0.96),rgba(4,4,10,0.25)_55%,transparent)]" />
            <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-4">
              <div>
                <p className="eyebrow text-[0.56rem]">After dark</p>
                <p className="display mt-1 text-[1.7rem] leading-none">
                  Your world. <span className="serif text-gradient">After dark.</span>
                </p>
              </div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <span className="brand-tile shrink-0">
                <img src="/brand/mark.svg" alt="" />
              </span>
            </div>
          </div>

          <div className="mb-6 text-center lg:mb-7">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/mark.svg" alt="" className="mx-auto hidden h-14 w-14 lg:block" />
            <p className="eyebrow mt-4 lg:mt-5">{isLogin ? "Welcome back" : "Join the night side"}</p>
            <h1 className="display mt-2.5 text-[clamp(2.3rem,5vw,3rem)]">
              {isLogin ? "Step back in." : "Make it yours."}
            </h1>
            <p className="mx-auto mt-3 max-w-sm text-[0.83rem] leading-relaxed text-[#b0b1c6]">
              {isLogin
                ? "Your library, watch progress, editor projects and messages are waiting."
                : "Every feature is free. No card, no timer, no locked tabs."}
            </p>
          </div>

          <form onSubmit={submit} className="auth-card" data-testid="auth-form">
            {!isLogin && (
              <div className="mb-3.5 grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block">Display name</span>
                  <span className="auth-input-wrap">
                    <UserRound size={15} />
                    <input
                      className="input"
                      value={form.displayName}
                      onChange={(e) => set("displayName", e.target.value)}
                      placeholder="Rin"
                      maxLength={40}
                      autoComplete="name"
                      required
                    />
                  </span>
                </label>
                <label className="block">
                  <span className="mb-1.5 block">Handle</span>
                  <span className="auth-input-wrap">
                    <AtSign size={15} />
                    <input
                      className="input no-toggle"
                      value={form.handle}
                      onChange={(e) => set("handle", e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))}
                      placeholder="rin_afterdark"
                      maxLength={20}
                      autoComplete="username"
                      required
                    />
                  </span>
                </label>
              </div>
            )}

            <label className="mb-3.5 block">
              <span className="mb-1.5 block">Email</span>
              <span className="auth-input-wrap">
                <Mail size={15} />
                <input
                  type="email"
                  className="input no-toggle"
                  value={form.email}
                  onChange={(e) => set("email", e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  required
                />
              </span>
            </label>

            <label className="mb-4 block">
              <span className="mb-1.5 block">Password</span>
              <span className="auth-input-wrap">
                <LockKeyhole size={15} />
                <input
                  type={showPassword ? "text" : "password"}
                  className="input"
                  value={form.password}
                  onChange={(e) => set("password", e.target.value)}
                  placeholder={!isLogin ? "At least 8 characters" : "Your password"}
                  autoComplete={isLogin ? "current-password" : "new-password"}
                  minLength={8}
                  required
                />
                <button
                  type="button"
                  className="auth-peek"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </span>
            </label>

            {error && (
              <p
                role="alert"
                className="mb-3 rounded-xl border border-[#f87171]/30 bg-[#f87171]/10 px-3 py-2 text-[0.76rem] text-[#fca5a5]"
              >
                {error}
              </p>
            )}

            <button type="submit" className="btn btn-primary btn-lg w-full" disabled={busy}>
              {busy ? <Loader2 size={16} className="animate-spin" /> : <ArrowRight size={16} />}
              {busy ? "Opening…" : isLogin ? "Sign in" : "Create account"}
            </button>

            <p className="mt-4 text-center text-[0.75rem] text-[#b0b1c6]">
              {isLogin ? (
                <>
                  New here?{" "}
                  <Link href="/signup" className="align-middle font-medium text-white underline decoration-white/30 underline-offset-4 transition-colors hover:decoration-white">
                    Create an account
                  </Link>
                </>
              ) : (
                <>
                  Already have an account?{" "}
                  <Link href="/login" className="align-middle font-medium text-white underline decoration-white/30 underline-offset-4 transition-colors hover:decoration-white">
                    Sign in
                  </Link>
                </>
              )}
            </p>
          </form>

          <p className="mx-auto mt-4 flex max-w-sm items-start justify-center gap-1.5 text-center text-[0.66rem] leading-relaxed text-[#a9a9c0]">
            <ShieldCheck size={12} className="mt-0.5 shrink-0" />
            Sessions are HTTP-only cookies. Passwords use scrypt hashing. Miraveil never stores a password in plain text.
          </p>
        </div>
      </div>
    </div>
  );
}
