"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Bell, BellRing, LockKeyhole, MessageSquare, Phone, Tv, BookOpen } from "lucide-react";
import type { NotificationPreferences } from "@/lib/notifications";
import {
  ensurePushSubscription,
  permissionLabel,
  pushSupported,
  removePushSubscription,
  sendSubscriptionToServer,
} from "@/lib/push-client";

const DEFAULT_PREFS: NotificationPreferences = {
  master: false,
  messages: true,
  calls: true,
  chapters: true,
  episodes: true,
};

const KIND_ROWS: Array<{
  key: "messages" | "calls" | "chapters" | "episodes";
  title: string;
  detail: string;
  icon: typeof MessageSquare;
}> = [
  { key: "messages", title: "Messages", detail: "A new direct message from someone.", icon: MessageSquare },
  { key: "calls", title: "Calls", detail: "An incoming voice or video call.", icon: Phone },
  { key: "chapters", title: "New chapters", detail: "A new chapter in a manga you follow.", icon: BookOpen },
  { key: "episodes", title: "New episodes", detail: "A new episode in a series in your library.", icon: Tv },
];

async function savePreferences(patch: Partial<NotificationPreferences>): Promise<NotificationPreferences> {
  const response = await fetch("/api/notifications/settings", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(patch),
  });
  if (!response.ok) throw new Error("Settings could not be saved.");
  const data = (await response.json()) as { preferences: NotificationPreferences };
  return data.preferences;
}

export default function NotificationSettingsClient() {
  const [prefs, setPrefs] = useState<NotificationPreferences>(DEFAULT_PREFS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [permission, setPermission] = useState("not asked");
  const [notice, setNotice] = useState("");
  const [permissionPrompt, setPermissionPrompt] = useState(false);

  const refreshPermission = useCallback(() => {
    setPermission(permissionLabel());
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch("/api/notifications/settings", { cache: "no-store" });
        if (!response.ok) throw new Error("Settings could not be loaded.");
        const data = (await response.json()) as { preferences: NotificationPreferences };
        if (cancelled) return;
        setPrefs(data.preferences);
        refreshPermission();
        if (
          data.preferences.master &&
          (!pushSupported() ||
            typeof Notification === "undefined" ||
            Notification.permission !== "granted")
        ) {
          setNotice(
            "This browser is not allowing notifications for this device. Allow them in your browser's site settings, then turn the master switch off and on again.",
          );
        }
        if (
          data.preferences.master &&
          pushSupported() &&
          typeof Notification !== "undefined" &&
          Notification.permission === "granted"
        ) {
          try {
            const subscription = await ensurePushSubscription();
            await sendSubscriptionToServer(subscription);
          } catch {
            setNotice("This browser could not restore its push subscription. Turn the master switch off and on to try again.");
          }
        }
      } catch {
        if (!cancelled) setNotice("Notification settings could not be loaded.");
      } finally {
        if (!cancelled) {
          setLoading(false);
          refreshPermission();
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshPermission]);

  async function enablePush(): Promise<void> {
    setSaving(true);
    setNotice("");
    try {
      const subscription = await ensurePushSubscription();
      if (!(await sendSubscriptionToServer(subscription))) {
        throw new Error("The device could not be saved.");
      }
      const next = await savePreferences({ master: true });
      setPrefs(next);
      setNotice("Push notifications are on for this device.");
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "Push notifications could not be enabled. Check your browser settings.",
      );
    } finally {
      setSaving(false);
      refreshPermission();
    }
  }

  async function toggleMaster(next: boolean): Promise<void> {
    if (saving) return;
    setNotice("");
    if (!next) {
      setSaving(true);
      try {
        await removePushSubscription();
        const saved = await savePreferences({ master: false });
        setPrefs(saved);
        setNotice("Push notifications are off for this device.");
      } catch {
        setNotice("The switch could not be saved. Try again.");
      } finally {
        setSaving(false);
        refreshPermission();
      }
      return;
    }

    if (!pushSupported()) {
      setNotice("This browser does not support push notifications.");
      return;
    }
    if (typeof Notification === "undefined") {
      setNotice("This browser does not support notifications.");
      return;
    }
    if (Notification.permission === "denied") {
      setNotice(
        "Your browser has blocked notifications for Miraveil. Allow them in your browser's site settings, then try again.",
      );
      refreshPermission();
      return;
    }
    if (Notification.permission === "default") {
      setPermissionPrompt(true);
      return;
    }
    await enablePush();
  }

  async function askBrowser(): Promise<void> {
    setPermissionPrompt(false);
    setNotice("");
    try {
      const result = await Notification.requestPermission();
      refreshPermission();
      if (result !== "granted") {
        setNotice(
          "Your browser refused notifications. You can allow them in your browser's site settings, then turn the master switch on again.",
        );
        return;
      }
      await enablePush();
    } catch {
      setNotice("The browser could not ask for permission.");
    }
  }

  async function toggleKind(key: "messages" | "calls" | "chapters" | "episodes"): Promise<void> {
    const previous = prefs;
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    setNotice("");
    try {
      const saved = await savePreferences({ [key]: next[key] });
      setPrefs(saved);
    } catch {
      setPrefs(previous);
      setNotice("That switch could not be saved. Try again.");
    }
  }

  return (
    <main className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      <Link href="/settings" className="mb-8 inline-flex items-center gap-2 text-sm text-mist/60 hover:text-mist">
        <ArrowLeft className="h-4 w-4" /> Settings
      </Link>

      <div className="mb-8">
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.22em] text-lilac/70">Settings</p>
        <h1 className="font-display text-3xl text-mist">Notification settings</h1>
        <p className="mt-3 text-sm leading-6 text-mist/55">
          Choose what reaches this device. The bell inside Miraveil always keeps your recent activity, even when push
          notifications are off.
        </p>
      </div>

      {notice ? (
        <div
          role="status"
          data-testid="notification-notice"
          className="mb-5 rounded-2xl border border-lilac/25 bg-lilac/10 px-4 py-3 text-sm text-mist/80"
        >
          {notice}
        </div>
      ) : null}

      <section className="mb-5 rounded-3xl border border-white/10 bg-panel/70 p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-lilac/15 text-lilac">
              {prefs.master ? <BellRing className="h-5 w-5" /> : <Bell className="h-5 w-5" />}
            </span>
            <div>
              <h2 className="font-display text-lg text-mist">Master push notifications</h2>
              <p className="mt-1 text-sm leading-5 text-mist/50">
                Turn on browser notifications for this device. We ask the browser only when you turn this on.
              </p>
            </div>
          </div>
          <Switch
            checked={prefs.master}
            disabled={loading || saving}
            onClick={() => void toggleMaster(!prefs.master)}
            label="Master push notifications"
            testId="master-notifications"
          />
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/10 pt-4 text-xs text-mist/40">
          <span className="inline-flex items-center gap-1.5">
            <LockKeyhole className="h-3.5 w-3.5" /> Browser permission:{" "}
            <strong className="font-medium text-mist/65">{permission}</strong>
          </span>
          <span>One subscription per device · private keys stay on the server</span>
        </div>
      </section>

      <section className="rounded-3xl border border-white/10 bg-panel/70 p-5 sm:p-6">
        <div className="mb-4">
          <h2 className="font-display text-lg text-mist">What to notify me about</h2>
          <p className="mt-1 text-sm text-mist/50">These switches still work when the master switch is off for the bell.</p>
        </div>
        <div className="divide-y divide-white/10">
          {KIND_ROWS.map((row) => {
            const Icon = row.icon;
            return (
              <div key={row.key} className="flex items-center justify-between gap-4 py-4 first:pt-1 last:pb-1">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/5 text-mist/55">
                    <Icon className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-medium text-mist/85">{row.title}</p>
                    <p className="mt-0.5 text-xs leading-5 text-mist/40">{row.detail}</p>
                  </div>
                </div>
                <Switch
                  checked={prefs[row.key]}
                  disabled={loading || saving}
                  onClick={() => void toggleKind(row.key)}
                  label={row.title}
                  testId={`${row.key}-toggle`}
                />
              </div>
            );
          })}
        </div>
      </section>

      <p className="mt-5 text-xs leading-5 text-mist/35">
        Calls use a high-priority notification so the screen can wake for an incoming call. Your browser may still
        silence push notifications when Do Not Disturb is on.
      </p>

      {permissionPrompt ? (
        <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/70 p-4 sm:items-center">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="permission-title"
            data-testid="permission-prompt"
            className="w-full max-w-md rounded-3xl border border-white/10 bg-[#17141f] p-6 shadow-2xl"
          >
            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-lilac/15 text-lilac">
              <BellRing className="h-5 w-5" />
            </div>
            <h2 id="permission-title" className="font-display text-xl text-mist">
              Turn on browser notifications?
            </h2>
            <p className="mt-2 text-sm leading-6 text-mist/55">
              Your browser will ask for permission next. Miraveil sends only the notifications you choose here.
            </p>
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setPermissionPrompt(false)}
              >
                Not now
              </button>
              <button type="button" className="btn btn-primary" onClick={() => void askBrowser()}>
                Allow notifications
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}

function Switch({
  checked,
  disabled,
  onClick,
  label,
  testId,
}: {
  checked: boolean;
  disabled: boolean;
  onClick: () => void;
  label: string;
  testId: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      data-testid={testId}
      disabled={disabled}
      onClick={onClick}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors disabled:cursor-wait disabled:opacity-60 ${
        checked ? "border-lilac bg-lilac" : "border-white/15 bg-white/10"
      }`}
    >
      <span
        className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
          checked ? "translate-x-6" : "translate-x-1"
        }`}
      />
    </button>
  );
}
