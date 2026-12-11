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
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(form),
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
    <div className="mx-auto flex min-h-[72vh] w-full max-w-md flex-col justify-center py-8">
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
            : "Every feature is free while Miraveil grows to 800,000 members."}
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
  );
}
