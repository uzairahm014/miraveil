"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  AtSign,
  Check,
  Clapperboard,
  Eye,
  EyeOff,
  Gamepad2,
  Loader2,
  LockKeyhole,
  Mail,
  Play,
  ShieldCheck,
  Sparkles,
  Star,
  UserRound,
} from "lucide-react";

function passwordScore(password: string): number {
  if (!password) return 0;
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/[0-9]/.test(password) || /[^a-zA-Z0-9]/.test(password)) score += 1;
  return Math.min(4, score);
}

const STRENGTH_LABEL = ["Too short", "Weak", "Fair", "Good", "Strong"];

export default function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const params = useSearchParams();
  const requestedNext = params.get("next") || "/";
  // Only allow a same-origin path. A full URL here would be an open redirect.
  const next =
    requestedNext.startsWith("/") && !requestedNext.startsWith("//") && !requestedNext.includes("\\")
      ? requestedNext
      : "/";
  const nextQuery = next !== "/" ? `?next=${encodeURIComponent(next)}` : "";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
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
  const strength = useMemo(() => passwordScore(form.password), [form.password]);
  const handleCaps = (event: React.KeyboardEvent<HTMLInputElement>) => {
    setCapsLock(event.getModifierState?.("CapsLock") ?? false);
  };

  return (
    <div className="auth-stage">
      <div className="auth-bg" aria-hidden="true">
        <span className="auth-orb auth-orb-a" />
        <span className="auth-orb auth-orb-b" />
        <span className="auth-orb auth-orb-c" />
        <span className="auth-grid" />
      </div>

      <header className="auth-topbar">
        <Link href="/" className="auth-brand" aria-label="Miraveil home">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <span className="brand-tile">
            <img src="/brand/mark.svg" alt="" />
          </span>
          <span>
            <span className="wordmark block text-[0.76rem] text-white">MIRAVEIL</span>
            <span className="mt-0.5 block text-[0.5rem] uppercase tracking-[0.28em] text-[#a8a8c2]">
              After dark
            </span>
          </span>
        </Link>
        <Link href="/" className="auth-home-link">
          Back to home <ArrowRight size={12} />
        </Link>
      </header>

      <main className="auth-shell">
        <section className="auth-form-col">
          {/* Compact hero on phones and tablets */}
          <div className="auth-mobile-art lg:hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/auth-hero.jpg" alt="" />
            <div className="auth-mobile-shade" />
            <div className="auth-mobile-copy">
              <p className="eyebrow text-[0.55rem]">Miraveil after dark</p>
              <p className="display mt-1.5 text-[1.65rem] leading-[0.95]">
                Your world. <span className="serif text-gradient">After dark.</span>
              </p>
            </div>
          </div>

          <div className="auth-heading">
            <span className="auth-badge">
              {isLogin ? <ShieldCheck size={12} /> : <Sparkles size={12} />}
              {isLogin ? "Secure sign in" : "Free forever · no card needed"}
            </span>
            <h1 className="display auth-title">
              {isLogin ? (
                <>
                  Welcome <span className="serif text-gradient">back.</span>
                </>
              ) : (
                <>
                  Enter the <span className="serif text-gradient">night.</span>
                </>
              )}
            </h1>
            <p className="auth-sub">
              {isLogin
                ? "Your anime library, watch progress, editor projects, Worlds, 20 apps and AI studio are waiting."
                : "One account opens anime, manga, the editor, Worlds, 20 apps, Neon Arena and your AI studio."}
            </p>
          </div>

          <form onSubmit={submit} className="auth-card" data-testid="auth-form" noValidate={false}>
            <div className="auth-card-glow" aria-hidden="true" />

            <div className="auth-switch" role="tablist" aria-label="Account access">
              <Link
                href={`/login${nextQuery}`}
                role="tab"
                aria-selected={isLogin}
                className={`auth-switch-tab ${isLogin ? "is-active" : ""}`}
                data-testid="auth-tab-login"
              >
                Sign in
              </Link>
              <Link
                href={`/signup${nextQuery}`}
                role="tab"
                aria-selected={!isLogin}
                className={`auth-switch-tab ${!isLogin ? "is-active" : ""}`}
                data-testid="auth-tab-signup"
              >
                Create account
              </Link>
            </div>

            {!isLogin && (
              <div className="mb-4 grid gap-3.5 sm:grid-cols-2">
                <label className="auth-field">
                  <span className="auth-label">Display name</span>
                  <span className="auth-input-wrap">
                    <UserRound size={16} />
                    <input
                      className="input no-toggle"
                      value={form.displayName}
                      onChange={(e) => set("displayName", e.target.value)}
                      placeholder="Rin"
                      maxLength={40}
                      autoComplete="name"
                      required
                    />
                  </span>
                </label>
                <label className="auth-field">
                  <span className="auth-label">Handle</span>
                  <span className="auth-input-wrap">
                    <AtSign size={16} />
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

            <label className="auth-field mb-4 block">
              <span className="auth-label">Email address</span>
              <span className="auth-input-wrap">
                <Mail size={16} />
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

            <label className="auth-field mb-2 block">
              <span className="auth-label">
                Password
                {isLogin && <span className="auth-label-hint">8+ characters</span>}
              </span>
              <span className="auth-input-wrap">
                <LockKeyhole size={16} />
                <input
                  type={showPassword ? "text" : "password"}
                  className="input"
                  value={form.password}
                  onChange={(e) => set("password", e.target.value)}
                  onKeyDown={handleCaps}
                  onKeyUp={handleCaps}
                  onBlur={() => setCapsLock(false)}
                  placeholder={!isLogin ? "Create a strong password" : "Enter your password"}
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
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </span>
            </label>

            {!isLogin && (
              <div className="auth-strength" aria-live="polite">
                <div className="auth-strength-bars">
                  {[0, 1, 2, 3].map((bar) => (
                    <span key={bar} data-on={strength > bar ? "true" : "false"} data-level={strength} />
                  ))}
                </div>
                <span className="auth-strength-label">{form.password ? STRENGTH_LABEL[strength] : "Use 8+ characters with a mix"}</span>
              </div>
            )}

            {capsLock && (
              <p className="auth-caps" role="status">
                Caps Lock is on.
              </p>
            )}

            {error && (
              <p role="alert" className="auth-error">
                {error}
              </p>
            )}

            <button type="submit" className="auth-submit" disabled={busy}>
              {busy ? <Loader2 size={17} className="animate-spin" /> : <ArrowRight size={17} />}
              <span>{busy ? "Opening your world…" : isLogin ? "Sign in to Miraveil" : "Create my free account"}</span>
            </button>

            <div className="auth-divider">
              <span />
              <em>{isLogin ? "New to Miraveil?" : "Already have an account?"}</em>
              <span />
            </div>

            <Link href={isLogin ? `/signup${nextQuery}` : `/login${nextQuery}`} className="auth-alt-link">
              {isLogin ? "Create an account — it takes 20 seconds" : "Sign in to your account"}
              <ArrowRight size={13} />
            </Link>
          </form>

          <div className="auth-trust">
            <span><ShieldCheck size={12} /> HTTP-only session</span>
            <span><LockKeyhole size={12} /> Scrypt password hash</span>
            <span><Check size={12} /> No card required</span>
          </div>
        </section>

        <aside className="auth-visual" aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/auth-hero.jpg" alt="" className="auth-visual-art" fetchPriority="high" />
          <div className="auth-visual-shade" />
          <div className="auth-visual-frame" />

          <div className="auth-visual-top">
            <span className="auth-visual-pill"><Star size={12} /> Built for night owls</span>
            <span className="auth-visual-live"><i /> Live now</span>
          </div>

          <div className="auth-visual-copy">
            <h2 className="display text-[clamp(2.8rem,4.2vw,4rem)] leading-[0.88] text-white">
              Your world.
              <span className="serif block text-gradient">After dark.</span>
            </h2>
            <p className="mt-4 max-w-[24rem] text-[0.86rem] leading-relaxed text-[#d4d4e6]">
              Anime, manga, the editor, wallpapers, music, the neon city and your AI companion. One account opens all of
              it.
            </p>
            <div className="auth-visual-features">
              <span><Play size={12} /> Anime + manga</span>
              <span><Clapperboard size={12} /> Editor</span>
              <span><Sparkles size={12} /> 20 apps</span>
              <span><Star size={12} /> Miraveil Worlds</span>
              <span><Gamepad2 size={12} /> Kisetsu Ward</span>
            </div>
            <div className="auth-visual-crew" data-testid="auth-crew">
              <div className="auth-crew-faces">
                {["shibu", "shino", "cat-eye", "lady-koi", "cool-heart"].map((face) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={face} src={`/models/thumbs/${face}.jpg`} alt="" loading="lazy" />
                ))}
              </div>
              <span>
                <b>5 anime avatars</b> · your look in Miraveil Worlds and Kisetsu Ward
              </span>
            </div>
          </div>

          <div className="auth-visual-stats" aria-hidden="true">
            <div><strong>4K</strong><span>in-player upscale</span></div>
            <div><strong>3D</strong><span>4 places</span></div>
            <div><strong>20</strong><span>apps</span></div>
          </div>

          <div className="auth-visual-quote">
            <span className="auth-visual-avatar">M</span>
            <div>
              <p>“The cleanest way to watch, create and hang out after dark.”</p>
              <span>Miraveil community</span>
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}
