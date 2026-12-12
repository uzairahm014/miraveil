"use client";

import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Loader2, LockKeyhole, Mail, AtSign, UserRound } from "lucide-react";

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

  return (
    <div className="mx-auto grid min-h-screen w-full max-w-6xl items-center gap-8 px-4 py-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12">
      <div className="relative hidden min-h-[640px] overflow-hidden rounded-[28px] border border-white/10 lg:block">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/auth-hero.jpg" alt="" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#05050a] via-[#05050a]/25 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-8">
          <p className="eyebrow">After dark</p>
          <h2 className="display mt-2 text-4xl leading-tight">
            Your world.
            <br />
            After dark.
          </h2>
          <p className="mt-3 max-w-xs text-[0.82rem] leading-relaxed text-white/60">
            Anime, manga, the editor, the city and your companion. One account opens all of it.
          </p>
        </div>
      </div>

      <div className="w-full max-w-md justify-self-center">
        <div className="relative mb-6 overflow-hidden rounded-2xl border border-white/10 lg:hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/auth-hero.jpg" alt="" className="h-44 w-full object-cover object-top" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#05050a] to-transparent" />
        </div>

      <div className="mb-7 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/mark.svg" alt="" className="mx-auto h-14 w-14" />
        <p className="eyebrow mt-4">{mode === "login" ? "Welcome back" : "Join the night side"}</p>
        <h1 className="display mt-2 text-4xl">
          {mode === "login" ? "Step back in." : "Make it yours."}
        </h1>
        <p className="mt-3 text-[0.82rem] leading-relaxed text-[#8b8b9e]">
          {mode === "login"
            ? "Your library, watch progress, editor projects and messages are waiting."
            : "Every feature is free. No card, no timer, no locked tabs."}
        </p>
      </div>

      <form onSubmit={submit} className="glass rounded-2xl p-5 sm:p-6">
        {mode === "signup" && (
          <div className="mb-3 grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block">Display name</span>
              <span className="relative block">
                <UserRound size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6f7083]" />
                <input
                  className="input pl-9"
                  style={{ paddingLeft: "2.25rem" }}
                  value={form.displayName}
                  onChange={(e) => set("displayName", e.target.value)}
                  placeholder="Rin"
                  maxLength={40}
                  required
                />
              </span>
            </label>
            <label className="block">
              <span className="mb-1.5 block">Handle</span>
              <span className="relative block">
                <AtSign size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6f7083]" />
                <input
                  className="input pl-9"
                  style={{ paddingLeft: "2.25rem" }}
                  value={form.handle}
                  onChange={(e) => set("handle", e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))}
                  placeholder="rin_afterdark"
                  maxLength={20}
                  required
                />
              </span>
            </label>
          </div>
        )}

        <label className="mb-3 block">
          <span className="mb-1.5 block">Email</span>
          <span className="relative block">
            <Mail size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6f7083]" />
            <input
              type="email"
              className="input pl-9"
              style={{ paddingLeft: "2.25rem" }}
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
          <span className="relative block">
            <LockKeyhole size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6f7083]" />
            <input
              type="password"
              className="input pl-9"
              style={{ paddingLeft: "2.25rem" }}
              value={form.password}
              onChange={(e) => set("password", e.target.value)}
              placeholder={mode === "signup" ? "At least 8 characters" : "Your password"}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              minLength={8}
              required
            />
          </span>
        </label>

        {error && <p className="mb-3 rounded-lg border border-[#f87171]/30 bg-[#f87171]/10 px-3 py-2 text-[0.75rem] text-[#fca5a5]">{error}</p>}

        <button type="submit" className="btn btn-primary w-full" disabled={busy}>
          {busy ? <Loader2 size={15} className="animate-spin" /> : <ArrowRight size={15} />}
          {busy ? "Opening…" : mode === "login" ? "Sign in" : "Create account"}
        </button>

        <p className="mt-4 text-center text-[0.75rem] text-[#8b8b9e]">
          {mode === "login" ? (
            <>
              New here?{" "}
              <Link href="/signup" className="text-white underline decoration-white/30 underline-offset-4">
                Create an account
              </Link>
            </>
          ) : (
            <>
              Already have an account?{" "}
              <Link href="/login" className="text-white underline decoration-white/30 underline-offset-4">
                Sign in
              </Link>
            </>
          )}
        </p>
      </form>
      <p className="mt-4 text-center text-[0.66rem] leading-relaxed text-[#61627a]">
        Sessions are HTTP-only cookies. Passwords use scrypt hashing. Miraveil never stores a password in plain text.
      </p>
      </div>
    </div>
  );
}
