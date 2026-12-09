"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Bot, Check, Copy, Loader2, Send, Square, Trash2, User } from "lucide-react";
import { CHAT_ROLES } from "./types";
import type { ChatMessage, Connection } from "./types";
import { jsonFetch } from "./client-data";

const SUGGESTIONS = [
  "Plan a 45-second AMV from clips I already own. Give me a shot list and a beat map.",
  "Review this React component for accessibility problems.",
  "Write the opening scene for an original anime set in a rainy city.",
  "Compare three ways to ramp speed smoothly in a timeline editor.",
];

export default function ChatPanel({
  signedIn,
  connections,
  activeId,
  onGoConnections,
}: {
  signedIn: boolean;
  connections: Connection[];
  activeId: string | null;
  onGoConnections: () => void;
}) {
  const [role, setRole] = useState<string>("assistant");
  const [connectionId, setConnectionId] = useState<string>(activeId ?? "");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const selected = connections.find((connection) => connection.id === connectionId) ?? connections[0] ?? null;

  useEffect(() => {
    if (!connectionId && activeId) setConnectionId(activeId);
  }, [activeId, connectionId]);

  useEffect(() => {
    const saved = localStorage.getItem("miraveil.ai.role");
    if (saved && CHAT_ROLES.some((item) => item.id === saved)) setRole(saved);
  }, []);

  useEffect(() => {
    if (!signedIn) {
      setLoaded(true);
      return;
    }
    let cancelled = false;
    jsonFetch<{ messages: { id: string; role: string; content: string }[] }>("/api/ai/chat?thread=studio")
      .then((data) => {
        if (cancelled) return;
        setMessages(
          data.messages
            .filter((message) => message.role === "user" || message.role === "assistant")
            .map((message) => ({
              id: message.id,
              role: message.role as "user" | "assistant",
              content: message.content,
            })),
        );
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [signedIn]);

  useEffect(() => {
    const node = scrollerRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages, sending]);

  const roleMeta = useMemo(() => CHAT_ROLES.find((item) => item.id === role) ?? CHAT_ROLES[0], [role]);

  function chooseRole(next: string) {
    setRole(next);
    try {
      localStorage.setItem("miraveil.ai.role", next);
    } catch {
      /* ignore */
    }
  }

  async function send(textOverride?: string) {
    const text = (textOverride ?? input).trim();
    if (!text || sending) return;
    if (!signedIn) {
      setError("Sign in to chat.");
      return;
    }
    if (!selected) {
      setError("Connect a model first. Chat will not invent an answer without one.");
      return;
    }
    setError(null);
    setInput("");
    const assistantId = crypto.randomUUID();
    const nextMessages: ChatMessage[] = [...messages, { role: "user", content: text }, { id: assistantId, role: "assistant", content: "" }];
    setMessages(nextMessages);
    setSending(true);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const payload = nextMessages
        .filter((message) => message.id !== assistantId)
        .slice(-20)
        .map((message) => ({ role: message.role, content: message.content }));
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ connectionId: selected.id, role, thread: "studio", messages: payload }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? `The request failed (${res.status}).`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let finished = false;

      while (!finished) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const blocks = buffer.split("\n\n");
        buffer = blocks.pop() ?? "";
        for (const block of blocks) {
          const line = block.split("\n").find((item) => item.startsWith("data:"));
          if (!line) continue;
          const raw = line.slice(5).trim();
          if (raw === "[DONE]") {
            finished = true;
            break;
          }
          let event: { type?: string; text?: string; message?: string };
          try {
            event = JSON.parse(raw) as { type?: string; text?: string; message?: string };
          } catch {
            continue;
          }
          const chunk = event.type === "delta" ? event.text : undefined;
          if (chunk) {
            setMessages((prev) =>
              prev.map((message) =>
                message.id === assistantId ? { ...message, content: message.content + chunk } : message,
              ),
            );
          } else if (event.type === "error") {
            setError(event.message ?? "The model stream stopped.");
            setMessages((prev) =>
              prev.map((message) =>
                message.id === assistantId
                  ? { ...message, error: true, content: message.content || "(no text returned)" }
                  : message,
              ),
            );
          }
        }
      }

      setMessages((prev) =>
        prev.map((message) =>
          message.id === assistantId && !message.content
            ? { ...message, error: true, content: "(The model returned no text.)" }
            : message,
        ),
      );
    } catch (caught) {
      if (caught instanceof DOMException && caught.name === "AbortError") {
        setError("Stopped.");
      } else {
        setError(caught instanceof Error ? caught.message : "The request failed.");
      }
      setMessages((prev) =>
        prev.map((message) =>
          message.id === assistantId && !message.content ? { ...message, error: true, content: "(stopped)" } : message,
        ),
      );
    } finally {
      setSending(false);
      abortRef.current = null;
      textareaRef.current?.focus();
    }
  }

  async function clearChat() {
    if (!window.confirm("Clear this conversation? Saved history will be deleted.")) return;
    try {
      await jsonFetch("/api/ai/chat?thread=studio", { method: "DELETE" });
      setMessages([]);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not clear the conversation.");
    }
  }

  async function copy(text: string, id: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
      setTimeout(() => setCopied(null), 1400);
    } catch {
      setError("The clipboard is blocked by the browser.");
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[250px_minmax(0,1fr)]">
      <aside className="panel h-fit p-4">
        <p className="eyebrow">Model</p>
        {connections.length === 0 ? (
          <div className="mt-2 rounded-xl border border-amber-300/20 bg-amber-300/[0.05] p-3">
            <p className="text-[0.76rem] text-amber-100">No model connected.</p>
            <button className="btn btn-sm mt-2 w-full" onClick={onGoConnections}>
              Set one up
            </button>
          </div>
        ) : (
          <select
            className="select mt-2 w-full"
            value={selected?.id ?? ""}
            onChange={(event) => setConnectionId(event.target.value)}
            aria-label="Active connection"
          >
            {connections.map((connection) => (
              <option key={connection.id} value={connection.id}>
                {connection.label} — {connection.model}
              </option>
            ))}
          </select>
        )}

        <p className="eyebrow mt-5">Role</p>
        <div className="mt-2 space-y-1">
          {CHAT_ROLES.map((item) => (
            <button
              key={item.id}
              onClick={() => chooseRole(item.id)}
              className="w-full rounded-lg px-2.5 py-2 text-left transition-colors"
              style={{
                background: role === item.id ? "color-mix(in srgb, var(--t-accent) 16%, transparent)" : "transparent",
                border: role === item.id ? "1px solid color-mix(in srgb, var(--t-accent) 38%, transparent)" : "1px solid transparent",
              }}
            >
              <span className="block text-[0.78rem] text-white">{item.label}</span>
              <span className="mt-0.5 block text-[0.65rem] leading-snug text-[#7c7d90]">{item.detail}</span>
            </button>
          ))}
        </div>

        <div className="mt-5 border-t border-white/[0.07] pt-3 text-[0.66rem] leading-relaxed text-[#6f7083]">
          <p>History is saved to your account. The model receives the last 20 messages plus the role prompt.</p>
          <p className="mt-2">This page cannot browse the web, run commands or touch your files.</p>
        </div>
      </aside>

      <section className="panel flex min-h-[620px] flex-col overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] px-4 py-3">
          <div className="flex items-center gap-2">
            <Bot size={15} style={{ color: "var(--t-accent-2)" }} />
            <span className="text-[0.8rem]">{roleMeta.label}</span>
            <span className="chip">{selected ? selected.model : "no model"}</span>
          </div>
          <div className="flex items-center gap-1.5">
            {messages.length > 0 && (
              <button className="btn btn-ghost btn-sm" onClick={() => void clearChat()}>
                <Trash2 size={13} /> Clear
              </button>
            )}
            {sending && (
              <button className="btn btn-sm" onClick={() => abortRef.current?.abort()}>
                <Square size={12} /> Stop
              </button>
            )}
          </div>
        </div>

        <div ref={scrollerRef} className="flex-1 space-y-4 overflow-y-auto p-4 sm:max-h-[52vh]" aria-live="polite">
          {!loaded && (
            <div className="flex items-center gap-2 text-[0.78rem] text-[#8b8b9e]">
              <Loader2 size={14} className="animate-spin" /> Loading history…
            </div>
          )}

          {loaded && messages.length === 0 && (
            <div className="mx-auto max-w-lg py-8 text-center">
              <span className="mx-auto grid h-12 w-12 place-items-center rounded-full border border-white/10">
                <Bot size={20} style={{ color: "var(--t-accent)" }} />
              </span>
              <p className="mt-4 text-sm text-white">
                {selected ? "Ask anything. The model is yours." : "Connect a model to start."}
              </p>
              <p className="mt-1 text-[0.75rem] leading-relaxed text-[#8b8b9e]">
                {selected
                  ? "Miraveil sends your messages to the endpoint you chose. It does not add fake replies."
                  : "Add Ollama, LM Studio, llama.cpp or a cloud endpoint in Connections. Without one, this panel stays honest and empty."}
              </p>
              <div className="mt-5 grid gap-2 text-left">
                {SUGGESTIONS.map((suggestion) => (
                  <button
                    key={suggestion}
                    className="rounded-xl border border-white/[0.07] px-3 py-2.5 text-[0.75rem] text-[#b9b9c9] transition-colors hover:border-white/20 hover:text-white"
                    onClick={() => void send(suggestion)}
                    disabled={!selected}
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((message, index) => {
            const assistant = message.role === "assistant";
            return (
              <div key={message.id ?? index} className={`flex gap-2.5 ${assistant ? "" : "flex-row-reverse"}`}>
                <span
                  className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full border border-white/10"
                  style={{ background: assistant ? "color-mix(in srgb, var(--t-accent) 16%, transparent)" : "rgba(255,255,255,0.04)" }}
                >
                  {assistant ? <Bot size={13} /> : <User size={13} />}
                </span>
                <div className={`group max-w-[86%] ${assistant ? "" : "text-right"}`}>
                  <div
                    className="rounded-2xl px-3.5 py-2.5 text-left text-[0.82rem] leading-relaxed whitespace-pre-wrap break-words"
                    style={{
                      background: assistant ? "color-mix(in srgb, var(--t-accent) 9%, rgba(255,255,255,0.02))" : "rgba(255,255,255,0.055)",
                      border: assistant
                        ? "1px solid color-mix(in srgb, var(--t-accent) 22%, transparent)"
                        : "1px solid rgba(255,255,255,0.08)",
                      color: message.error ? "#fda4af" : "#e8e8f1",
                    }}
                  >
                    {message.content || (sending && assistant ? "▍" : "")}
                  </div>
                  {assistant && message.content && (
                    <button
                      className="mt-1 flex items-center gap-1 text-[0.62rem] text-[#6f7083] opacity-0 transition-opacity group-hover:opacity-100"
                      onClick={() => void copy(message.content, message.id ?? String(index))}
                    >
                      {copied === (message.id ?? String(index)) ? <Check size={11} /> : <Copy size={11} />}
                      {copied === (message.id ?? String(index)) ? "Copied" : "Copy"}
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {sending && messages[messages.length - 1]?.content === "" && (
            <p className="text-[0.68rem] text-[#6f7083]">Waiting for {selected?.label ?? "the model"}…</p>
          )}
        </div>

        {error && (
          <div className="mx-4 mb-2 flex items-start gap-2 rounded-xl border border-rose-400/25 bg-rose-400/[0.06] px-3 py-2 text-[0.73rem] text-rose-200">
            <AlertTriangle size={14} className="mt-0.5 shrink-0" />
            <span className="flex-1">{error}</span>
            <button onClick={() => setError(null)} className="text-rose-200/70 hover:text-white" aria-label="Dismiss error">
              ×
            </button>
          </div>
        )}

        <div className="border-t border-white/[0.07] p-3">
          <div className="flex items-end gap-2">
            <textarea
              ref={textareaRef}
              className="input min-h-[46px] max-h-40 resize-y py-2.5 text-[0.84rem]"
              rows={1}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void send();
                }
              }}
              placeholder={
                selected ? `Message ${selected.model} as ${roleMeta.label.toLowerCase()}…` : "Connect a model to start…"
              }
              aria-label="Message"
              disabled={sending}
            />
            <button
              className="btn btn-primary h-[46px] px-4"
              onClick={() => void send()}
              disabled={sending || !input.trim() || !selected}
              aria-label="Send message"
            >
              {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
            </button>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[0.62rem] text-[#5f6074]">
            <span>Enter sends · Shift+Enter adds a line</span>
            <span>{selected ? `${selected.baseUrl}` : "No endpoint selected"}</span>
          </div>
        </div>
      </section>

      {!signedIn && (
        <div className="lg:col-span-2">
          <div className="panel flex flex-wrap items-center justify-between gap-3 p-4">
            <p className="text-[0.8rem] text-[#b9b9c9]">Chat history and model connections need an account.</p>
            <Link href="/signup" className="btn btn-primary btn-sm">
              Create one
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
