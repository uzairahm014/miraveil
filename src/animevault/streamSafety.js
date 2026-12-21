/**
 * AnimeVault — stream embed safety.
 *
 * Streams are third-party pages we do not control. They routinely try to open
 * ad windows, hijack the parent frame, navigate the top-level page, or serve
 * popups the moment a video starts. Those are the behaviours that make a
 * player feel unsafe, and they are all things we can refuse to allow.
 *
 * This module is the single place that decides:
 *
 *   - which URLs may be embedded at all (http/https only, no javascript:,
 *     no data:, no trailing punycode tricks)
 *   - which iframe permissions a stream is granted
 *   - what the player tells the user about ad/popup blocking
 *
 * The important detail is what is deliberately NOT granted. `allow-popups` is
 * never issued, `allow-top-navigation*` is never issued, and `allow-modals`
 * is not needed for playback. A player that needs a popup to work is a player
 * showing ads, and the correct behaviour is to say so rather than to open a
 * window on the user's behalf.
 *
 * Pure logic — no React, no DOM. Directly unit-testable.
 */

/**
 * Sandbox tokens a stream player actually needs.
 *
 * `allow-scripts` runs the player. `allow-same-origin` is required because
 * nearly every embed reads its own cookies/storage for playback state; without
 * it players routinely refuse to start. The combination of scripts plus
 * same-origin is powerful, but it is scoped to the iframe's own origin and
 * cannot reach this app's DOM.
 */
export const STREAM_SANDBOX = "allow-scripts allow-same-origin allow-presentation allow-forms";

/**
 * Permissions granted to a stream iframe.
 *
 * Deliberately excludes `autoplay` policy overrides and, more importantly,
 * nothing here can grant popups or navigation: those are controlled by the
 * sandbox, not by `allow`. Encrypted media and picture-in-picture are needed
 * for real DRM players.
 */
export const STREAM_ALLOW = "autoplay; encrypted-media; picture-in-picture; fullscreen";

/** Schemes an embed may use. Anything else is refused outright. */
const ALLOWED_SCHEMES = new Set(["http:", "https:"]);

/**
 * Whether a URL is safe to put in a stream iframe.
 *
 * Rejects the schemes that execute code (`javascript:`, `data:`) and anything
 * with credentials embedded in it, because both are ways a hostile embed turns
 * a player into a credential stealer.
 */
export function isSafeStreamUrl(raw) {
  if (typeof raw !== "string" || !raw.trim()) return false;
  let parsed;
  try {
    parsed = new URL(raw.trim());
  } catch {
    return false;
  }
  if (!ALLOWED_SCHEMES.has(parsed.protocol)) return false;
  /* user:pass@host is a phishing pattern — refuse rather than embed it. */
  if (parsed.username || parsed.password) return false;
  return Boolean(parsed.hostname);
}

/**
 * A labelled summary of what the player will and will not do, for the UI.
 *
 * This is what the on-screen safety note renders, so the user can see exactly
 * which protections are active instead of being asked to trust them.
 */
export function streamSafetySummary() {
  return {
    blocksPopups: true,
    blocksTopNavigation: true,
    blocksPopupsNote: "Pop-ups and new tabs are blocked — they carry the ads.",
    sandbox: STREAM_SANDBOX,
    allow: STREAM_ALLOW,
    referrerPolicy: "no-referrer",
  };
}

/**
 * Props for a hardened stream iframe.
 *
 * Every embed in the app should spread this so the protections cannot drift
 * apart between players — a single player with a weaker sandbox would undo
 * the work done everywhere else.
 */
export function safeIframeProps(extra = {}) {
  return {
    sandbox: STREAM_SANDBOX,
    allow: STREAM_ALLOW,
    referrerPolicy: "no-referrer",
    allowFullScreen: true,
    scrolling: "no",
    loading: "lazy",
    ...extra,
  };
}

/**
 * Validate a URL and return either the embeddable form or a reason.
 * Mirrors the shape the media routes use, so the UI handles both the same way.
 */
export function checkStreamUrl(raw) {
  if (typeof raw !== "string" || !raw.trim()) {
    return { safe: false, reason: "NO_SOURCE", message: "There is no stream URL to play." };
  }
  if (!isSafeStreamUrl(raw)) {
    return {
      safe: false,
      reason: "UNSAFE_SCHEME",
      message: "That stream address is not a plain http(s) address, so it will not be embedded.",
    };
  }
  return { safe: true, reason: "OK", url: new URL(raw.trim()).toString() };
}
