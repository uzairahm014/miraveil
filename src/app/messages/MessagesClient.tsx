"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Flag,
  ImagePlus,
  Loader2,
  MessageSquare,
  Mic,
  MoreHorizontal,
  Phone,
  Plus,
  Send,
  Smile,
  Sparkles,
  Square,
  ShieldBan,
  Trash2,
  Users,
  Video,
  X,
} from "lucide-react";
import type { ChatMessage, ThreadMember, ThreadSummary } from "@/lib/community";
import type { PublicUser } from "@/lib/types";
import { apiJson, Avatar, timeAgo } from "@/app/community/format";
import { uploadJson } from "@/lib/client-upload";
import { CallLayer, useCallController } from "./CallCenter";

type ThreadDetail = {
  id: string;
  kind: string;
  title: string | null;
  members: ThreadMember[];
  messages: ChatMessage[];
  displayName: string;
  blocked: boolean;
};

type Creator = { handle: string; displayName: string; avatarUrl: string | null };
type Attachment = { url: string; name: string; kind: "image" | "video" | "audio" };

const EMOJIS = ["😀", "😂", "🥹", "😍", "😎", "😭", "🔥", "✨", "💜", "🌙", "🎧", "🍜", "👀", "🫶", "😴", "🎮"];
const STICKERS = ["💜", "✨", "🌸", "🔥", "🌙", "🎧", "🍜", "😴", "🥹", "🎮", "👾", "🫶"];

export default function MessagesClient({
  viewer,
  initialThread,
  initialTo,
}: {
  viewer: PublicUser;
  initialThread: string | null;
  initialTo: string | null;
}) {
  const [threads, setThreads] = useState<ThreadSummary[]>([]);
  const [activeId, setActiveId] = useState<string | null>(initialThread);
  const [detail, setDetail] = useState<ThreadDetail | null>(null);
  const [typing, setTyping] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [attachment, setAttachment] = useState<Attachment | null>(null);
  const [panel, setPanel] = useState<"emoji" | "sticker" | null>(null);
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState<"idle" | "send" | "upload">("idle");
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("");
  const [newChat, setNewChat] = useState(false);
  const [menu, setMenu] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const typingSent = useRef(0);
  const startedTo = useRef(false);

  const loadThreads = useCallback(async () => {
    try {
      const data = await apiJson<{ threads: ThreadSummary[] }>("/api/messages/threads");
      setThreads(data.threads);
    } catch {
      /* keep the current list if polling fails */
    }
  }, []);

  const loadDetail = useCallback(async (id: string) => {
    try {
      const data = await apiJson<{ thread: ThreadDetail; typing: string[] }>(`/api/messages/threads/${id}`);
      setDetail(data.thread);
      setTyping(data.typing);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open the conversation.");
    }
  }, []);

  const refreshAfterCall = useCallback(() => {
    if (activeId) void loadDetail(activeId);
    void loadThreads();
  }, [activeId, loadDetail, loadThreads]);

  const call = useCallController({
    viewerId: viewer.id,
    detail,
    onOpenThread: (threadId) => {
      setActiveId(threadId);
      setMenu(false);
    },
    onChanged: refreshAfterCall,
  });

  useEffect(() => {
    void loadThreads();
    const timer = setInterval(() => {
      if (!document.hidden) void loadThreads();
    }, 5000);
    return () => clearInterval(timer);
  }, [loadThreads]);

  useEffect(() => {
    if (!initialTo || startedTo.current) return;
    startedTo.current = true;
    apiJson<{ threadId: string }>("/api/messages/threads", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ handle: initialTo }),
    })
      .then((data) => {
        setActiveId(data.threadId);
        void loadThreads();
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not start the conversation."));
  }, [initialTo, loadThreads]);

  useEffect(() => {
    if (!activeId) {
      setDetail(null);
      return;
    }
    void loadDetail(activeId);
    const timer = setInterval(() => {
      if (!document.hidden) void loadDetail(activeId);
    }, 4000);
    return () => clearInterval(timer);
  }, [activeId, loadDetail]);

  useEffect(() => {
    if (!activeId) return;
    const timer = setInterval(async () => {
      if (document.hidden) return;
      try {
        const data = await apiJson<{ typing: string[] }>(`/api/messages/typing?threadId=${activeId}`);
        setTyping(data.typing);
      } catch {
        /* ignore typing failures */
      }
    }, 2500);
    return () => clearInterval(timer);
  }, [activeId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [detail?.messages.length, activeId, typing.length]);

  // Never leave the microphone live after leaving a conversation.
  useEffect(() => {
    return () => {
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== "inactive") {
        recorder.onstop = null;
        recorder.stop();
        recorder.stream.getTracks().forEach((track) => track.stop());
        recorderRef.current = null;
        setRecording(false);
      }
    };
  }, [activeId]);

  useEffect(() => {
    if (!panel) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPanel(null);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [panel]);

  async function send() {
    if (!activeId) return;
    if (!text.trim() && !attachment) return;
    setBusy("send");
    setError("");
    try {
      const voice = attachment?.kind === "audio";
      const body = `${voice ? "[[voice]]" : ""}${text.trim()}`;
      const data = await apiJson<{ thread: ThreadDetail }>(`/api/messages/threads/${activeId}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ body, mediaUrl: attachment?.url ?? null }),
      });
      setDetail(data.thread);
      setText("");
      setAttachment(null);
      setPanel(null);
      void loadThreads();
      void apiJson("/api/messages/typing", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ threadId: activeId, typing: false }),
      }).catch(() => undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the message.");
    } finally {
      setBusy("idle");
    }
  }

  function notifyTyping(value: string) {
    setText(value.slice(0, 2000));
    if (!activeId) return;
    const now = Date.now();
    if (now - typingSent.current < 2000) return;
    typingSent.current = now;
    void apiJson("/api/messages/typing", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ threadId: activeId, typing: true }),
    }).catch(() => undefined);
  }

  async function upload(file: File) {
    setBusy("upload");
    setError("");
    try {
      const data = await uploadJson<{ url: string; kind: "image" | "video" | "audio" }>("/api/messages/upload", file);
      setAttachment({ url: data.url, name: file.name.slice(0, 80), kind: data.kind });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload the attachment.");
    } finally {
      setBusy("idle");
    }
  }

  function insertEmoji(emoji: string) {
    notifyTyping(`${text}${emoji}`.slice(0, 2000));
    composerRef.current?.focus();
  }

  async function sendSticker(sticker: string) {
    if (!activeId || busy !== "idle") return;
    setBusy("send");
    setError("");
    try {
      const data = await apiJson<{ thread: ThreadDetail }>(`/api/messages/threads/${activeId}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ body: `[[sticker]]${sticker}`, mediaUrl: null }),
      });
      setDetail(data.thread);
      setPanel(null);
      void loadThreads();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the sticker.");
    } finally {
      setBusy("idle");
    }
  }

  async function toggleRecording() {
    if (recording) {
      recorderRef.current?.stop();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Voice recording is not supported in this browser.");
      return;
    }
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks: Blob[] = [];
      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        setRecording(false);
        const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
        const extension = blob.type.includes("ogg") ? "ogg" : blob.type.includes("mp4") ? "m4a" : "webm";
        void upload(new File([blob], `voice-${Date.now()}.${extension}`, { type: blob.type || "audio/webm" }));
      };
      recorder.start();
      recorderRef.current = recorder;
      setRecording(true);
      setPanel(null);
    } catch {
      setError("Microphone access was refused. Allow it in the browser to record a voice note.");
    }
  }

  async function removeMessage(id: string) {
    if (!window.confirm("Delete this message for everyone?")) return;
    try {
      await apiJson(`/api/messages/messages/${id}`, { method: "DELETE" });
      if (activeId) void loadDetail(activeId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete the message.");
    }
  }

  async function blockOther(member: ThreadMember) {
    setMenu(false);
    if (!window.confirm(`Block @${member.handle}?`)) return;
    try {
      await apiJson("/api/community/block", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ handle: member.handle, blocked: true }),
      });
      setError(`@${member.handle} is blocked. They cannot message you now.`);
      void loadThreads();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not block this account.");
    }
  }

  async function reportThread() {
    setMenu(false);
    if (!activeId) return;
    const reason = window.prompt("Why are you reporting this conversation?", "Harassment or spam");
    if (reason === null) return;
    try {
      await apiJson("/api/messages/report", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ threadId: activeId, reason }),
      });
      setError("Report sent to the Miraveil team.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the report.");
    }
  }

  const others = detail?.members.filter((member) => member.id !== viewer.id) ?? [];
  const other = others[0];
  const typingNames = typing
    .map((id) => detail?.members.find((member) => member.id === id)?.displayName)
    .filter((name): name is string => Boolean(name));
  const visibleThreads = threads.filter((thread) =>
    filter.trim() ? thread.displayName.toLowerCase().includes(filter.trim().toLowerCase()) : true,
  );

  return (
    <div className="pb-6">
      <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Messages</p>
          <h1 className="display mt-1 text-[clamp(1.7rem,3vw,2.4rem)]">Private lines</h1>
          <p className="mt-1.5 text-[0.8rem] text-[#8b8b9e]">One-to-one and group conversations. Polling keeps them fresh every few seconds.</p>
        </div>
        <button className="btn btn-primary btn-sm" onClick={() => setNewChat(true)}>
          <Plus size={14} /> New conversation
        </button>
      </header>

      {error && (
        <div className="mb-3 flex items-start justify-between gap-3 rounded-xl border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-[0.76rem] text-rose-200">
          <span>{error}</span>
          <button onClick={() => setError("")} aria-label="Dismiss">
            <X size={13} />
          </button>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[330px_minmax(0,1fr)]">
        <section className={`panel flex h-[calc(100vh-220px)] min-h-[480px] flex-col overflow-hidden ${activeId ? "hidden lg:flex" : ""}`}>
          <div className="border-b border-white/[0.06] p-3">
            <input
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              placeholder="Search conversations"
              className="input h-9 py-1.5 text-[0.78rem]"
              aria-label="Search conversations"
            />
          </div>
          <div className="flex-1 overflow-y-auto">
            {visibleThreads.map((thread) => {
              const member = thread.members.find((person) => person.id !== viewer.id);
              const active = thread.id === activeId;
              return (
                <button
                  key={thread.id}
                  onClick={() => {
                    setActiveId(thread.id);
                    setMenu(false);
                  }}
                  className="flex w-full items-center gap-3 border-b border-white/[0.04] px-3 py-3 text-left transition-colors hover:bg-white/[0.035]"
                  style={{ background: active ? "color-mix(in srgb, var(--t-accent) 12%, transparent)" : undefined }}
                >
                  {thread.kind === "group" ? (
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/[0.07]">
                      <Users size={17} />
                    </span>
                  ) : (
                    <Avatar src={member?.avatarUrl ?? null} name={thread.displayName} size={40} />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-[0.82rem]">{thread.displayName}</span>
                      <span className="shrink-0 text-[0.6rem] text-[#61627a]">{thread.lastAt ? timeAgo(thread.lastAt) : ""}</span>
                    </span>
                    <span className="mt-0.5 flex items-center justify-between gap-2">
                      <span className="truncate text-[0.7rem] text-[#8b8b9e]">{thread.lastBody || "No messages yet"}</span>
                      {thread.unread > 0 && (
                        <span className="grid h-4 min-w-4 shrink-0 place-items-center rounded-full bg-[color:var(--t-accent)] px-1 text-[0.58rem] font-semibold text-[#07070c]">
                          {thread.unread}
                        </span>
                      )}
                    </span>
                  </span>
                </button>
              );
            })}
            {visibleThreads.length === 0 && (
              <div className="flex flex-col items-center gap-2 px-5 py-12 text-center">
                <MessageSquare size={20} className="text-[#8b8b9e]" />
                <p className="text-[0.78rem] text-[#8b8b9e]">No conversations yet.</p>
                <button className="btn btn-sm" onClick={() => setNewChat(true)}>
                  Start one
                </button>
              </div>
            )}
          </div>
        </section>

        <section className={`panel flex h-[calc(100vh-220px)] min-h-[480px] flex-col overflow-hidden ${activeId ? "" : "hidden lg:flex"}`}>
          {detail ? (
            <>
              <header className="flex items-center gap-3 border-b border-white/[0.06] px-3 py-2.5">
                <button className="icon-btn h-8 w-8 lg:hidden" onClick={() => setActiveId(null)} aria-label="Back to conversations">
                  <ArrowLeft size={15} />
                </button>
                {detail.kind === "group" ? (
                  <span className="grid h-9 w-9 place-items-center rounded-full bg-white/[0.07]">
                    <Users size={16} />
                  </span>
                ) : (
                  <Avatar src={other?.avatarUrl ?? null} name={detail.displayName} size={38} />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h2 className="truncate text-[0.88rem] font-medium">{detail.displayName}</h2>
                    {other?.online && detail.kind === "dm" && (
                      <span className="flex items-center gap-1 text-[0.62rem] text-emerald-300">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> online
                      </span>
                    )}
                  </div>
                  <p className="truncate text-[0.66rem] text-[#8b8b9e]">
                    {typingNames.length > 0
                      ? `${typingNames.join(", ")} typing…`
                      : detail.kind === "group"
                        ? `${detail.members.length} members`
                        : `@${other?.handle ?? ""}`}
                  </p>
                </div>
                {detail.kind === "dm" && (call.canStartVoice || call.canStartVideo) && (
                  <div className="flex shrink-0 items-center gap-0.5">
                    {call.canStartVoice && (
                      <button
                        className="icon-btn h-8 w-8"
                        onClick={() => void call.start("voice")}
                        disabled={call.starting}
                        aria-label="Start voice call"
                        title="Voice call"
                      >
                        <Phone size={15} />
                      </button>
                    )}
                    {call.canStartVideo && (
                      <button
                        className="icon-btn h-8 w-8"
                        onClick={() => void call.start("video")}
                        disabled={call.starting}
                        aria-label="Start video call"
                        title="Video call"
                      >
                        <Video size={15} />
                      </button>
                    )}
                  </div>
                )}
                <div className="relative">
                  <button className="icon-btn h-8 w-8" onClick={() => setMenu((open) => !open)} aria-label="Conversation menu">
                    <MoreHorizontal size={16} />
                  </button>
                  {menu && (
                    <div className="absolute right-0 top-9 z-30 w-44 overflow-hidden rounded-xl border border-white/10 bg-[#0d0e16] py-1 text-[0.76rem] shadow-2xl">
                      {other && (
                        <button className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-white/[0.06]" onClick={() => blockOther(other)}>
                          <ShieldBan size={13} /> Block @{other.handle}
                        </button>
                      )}
                      <button className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-white/[0.06]" onClick={reportThread}>
                        <Flag size={13} /> Report conversation
                      </button>
                    </div>
                  )}
                </div>
              </header>

              <div className="flex-1 space-y-2.5 overflow-y-auto px-3 py-4">
                {detail.messages.map((message) => {
                  const seen = detail.members.some(
                    (member) =>
                      member.id !== viewer.id &&
                      member.lastReadAt &&
                      new Date(member.lastReadAt).getTime() >= new Date(message.createdAt).getTime(),
                  );
                  return (
                    <MessageBubble
                      key={message.id}
                      message={message}
                      seen={seen}
                      onDelete={() => removeMessage(message.id)}
                    />
                  );
                })}
                {detail.messages.length === 0 && (
                  <p className="py-10 text-center text-[0.78rem] text-[#8b8b9e]">This conversation is empty. Say hello.</p>
                )}
                <div ref={bottomRef} />
              </div>

              {attachment && (
                <div className="mx-3 mb-2 flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[0.7rem] text-[#c9c9d8]">
                  <span className="truncate">Attached: {attachment.name}</span>
                  <button onClick={() => setAttachment(null)} aria-label="Remove attachment">
                    <X size={13} />
                  </button>
                </div>
              )}

              <div className="border-t border-white/[0.06] p-2.5">
                <div className="flex items-end gap-2">
                  <label className="icon-btn h-9 w-9 shrink-0 cursor-pointer" title="Attach media">
                    {busy === "upload" ? <Loader2 size={15} className="animate-spin" /> : <ImagePlus size={15} />}
                    <input
                      type="file"
                      className="sr-only"
                      accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime,audio/webm,audio/ogg,audio/mp4,audio/mpeg,audio/wav"
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) void upload(file);
                        event.target.value = "";
                      }}
                      aria-label="Attach a file"
                    />
                  </label>
                  <div className="relative flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      className="icon-btn h-9 w-9"
                      aria-label="Emoji"
                      aria-expanded={panel === "emoji"}
                      title="Emoji"
                      onClick={() => setPanel(panel === "emoji" ? null : "emoji")}
                    >
                      <Smile size={15} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn h-9 w-9"
                      aria-label="Stickers"
                      aria-expanded={panel === "sticker"}
                      title="Stickers"
                      onClick={() => setPanel(panel === "sticker" ? null : "sticker")}
                    >
                      <Sparkles size={15} />
                    </button>
                    <button
                      type="button"
                      className={`icon-btn h-9 w-9 ${recording ? "text-rose-300" : ""}`}
                      aria-label={recording ? "Stop recording" : "Record voice note"}
                      title={recording ? "Stop recording" : "Voice note"}
                      onClick={() => void toggleRecording()}
                    >
                      {recording ? <Square size={13} fill="currentColor" /> : <Mic size={15} />}
                    </button>
                    {panel && (
                      <div className="absolute bottom-11 left-0 z-30 w-60 rounded-xl border border-white/10 bg-[#0b0d14] p-2 shadow-2xl">
                        <p className="px-1 pb-1 text-[0.6rem] uppercase tracking-[0.18em] text-[#8b8b9e]">
                          {panel === "emoji" ? "Emoji" : "Stickers"}
                        </p>
                        <div className={panel === "emoji" ? "grid grid-cols-8 gap-0.5" : "grid grid-cols-4 gap-1"}>
                          {(panel === "emoji" ? EMOJIS : STICKERS).map((item) => (
                            <button
                              key={item}
                              type="button"
                              className="grid h-7 place-items-center rounded-md text-lg hover:bg-white/10"
                              onMouseDown={(event) => event.preventDefault()}
                              onClick={() => (panel === "emoji" ? insertEmoji(item) : void sendSticker(item))}
                              aria-label={panel === "emoji" ? `Insert ${item}` : `Send sticker ${item}`}
                            >
                              {item}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                  <textarea
                    ref={composerRef}
                    value={text}
                    onChange={(event) => notifyTyping(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && !event.shiftKey) {
                        event.preventDefault();
                        void send();
                      }
                    }}
                    rows={1}
                    placeholder={recording ? "Recording a voice note…" : "Write a message…"}
                    className="input min-h-[38px] min-w-0 flex-1 resize-y py-2 text-[0.82rem]"
                  />
                  <button
                    className="btn btn-primary grid h-9 w-9 shrink-0 place-items-center rounded-full p-0"
                    onClick={send}
                    disabled={busy !== "idle" || (!text.trim() && !attachment)}
                    aria-label="Send message"
                  >
                    {busy === "send" ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                  </button>
                </div>
                <p className="mt-1.5 flex flex-wrap justify-between gap-1 text-[0.6rem] text-[#5f6074]">
                  <span>Images up to 2 MB · voice notes up to 5 MB · videos up to 8 MB</span>
                  <span>Enter sends. Shift+Enter adds a line.</span>
                </p>
              </div>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
              <MessageSquare size={22} className="text-[#8b8b9e]" />
              <p className="display text-lg">Pick a conversation</p>
              <p className="max-w-xs text-[0.78rem] leading-relaxed text-[#8b8b9e]">
                Choose a thread on the left, or start a new direct message or group chat.
              </p>
              <button className="btn btn-sm" onClick={() => setNewChat(true)}>
                <Plus size={13} /> New conversation
              </button>
            </div>
          )}
        </section>
      </div>

      {newChat && (
        <NewChatModal
          onClose={() => setNewChat(false)}
          onCreated={(id) => {
            setNewChat(false);
            setActiveId(id);
            void loadThreads();
          }}
        />
      )}

      <CallLayer controller={call} />
    </div>
  );
}

function MessageBubble({ message, seen, onDelete }: { message: ChatMessage; seen: boolean; onDelete: () => void }) {
  if (!message.deleted && message.id.startsWith("msg_call_") && message.body.startsWith("📞 ")) {
    return (
      <div className="my-1.5 flex items-center justify-center gap-2 text-[0.66rem] text-[#8b8b9e]" data-testid="call-line">
        <span className="grid h-5 w-5 place-items-center rounded-full bg-white/[0.07] text-[color:var(--t-accent-2)]">
          <Phone size={10} />
        </span>
        <span>{message.body.replace(/^📞 /, "")}</span>
        <span className="text-[0.58rem] text-[#5f6074]">· {timeAgo(message.createdAt)}</span>
      </div>
    );
  }
  const mediaUrl = message.mediaUrl ?? "";
  const queryKind = /[?&]kind=(image|audio|video)(?:&|$)/i.exec(mediaUrl)?.[1]?.toLowerCase();
  const isImage = queryKind === "image" || /\.(jpg|jpeg|png|webp|gif)(\?|$)/i.test(mediaUrl);
  const isAudio = queryKind === "audio" || (queryKind !== "video" && /\.(webm|ogg|m4a|mp3|wav)(\?|$)/i.test(mediaUrl));
  const voiceMarker = message.body.startsWith("[[voice]]");
  const stickerMarker = message.body.startsWith("[[sticker]]");
  // Markers only change the rendering when the attachment and length agree.
  const isVoice = voiceMarker && isAudio;
  const isSticker = stickerMarker && message.body.length <= 14;
  const body = isVoice || isSticker ? message.body.replace(/^\[\[(voice|sticker)\]\]/, "") : message.body;
  return (
    <div className={`group flex ${message.isOwn ? "justify-end" : "justify-start"}`}>
      <div className={`max-w-[82%] ${message.isOwn ? "text-right" : ""}`}>
        {!message.isOwn && (
          <Link href={`/u/${message.sender.handle}`} className="mb-0.5 block text-[0.62rem] text-[#8b8b9e] hover:underline">
            {message.sender.displayName}
          </Link>
        )}
        <div
          className={`inline-block max-w-full rounded-2xl px-3 py-2 text-left text-[0.82rem] leading-relaxed ${
            message.isOwn ? "text-[#07070c]" : "bg-white/[0.06] text-[#e2e2ee]"
          }`}
          style={{ background: message.isOwn ? "linear-gradient(135deg, var(--t-accent), var(--t-accent-2))" : undefined }}
        >
          {message.deleted ? (
            <span className="italic opacity-70">Message deleted</span>
          ) : (
            <>
              {isSticker && body && <p className="text-5xl leading-none">{body}</p>}
              {!isSticker && body && <p className="whitespace-pre-wrap break-words">{body}</p>}
              {message.mediaUrl && (
                <div className="mt-1.5 overflow-hidden rounded-lg">
                  {isVoice ? (
                    <audio src={message.mediaUrl} controls preload="metadata" className="w-60 max-w-full" />
                  ) : isImage ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={message.mediaUrl} alt="" loading="lazy" className="max-h-64 w-full object-cover" />
                  ) : (
                    <video src={message.mediaUrl} controls className="max-h-64 w-full" />
                  )}
                </div>
              )}
            </>
          )}
        </div>
        <div className={`mt-0.5 flex items-center gap-2 text-[0.58rem] text-[#61627a] ${message.isOwn ? "justify-end" : ""}`}>
          <span>{timeAgo(message.createdAt)}</span>
          {message.isOwn && seen && !message.deleted && <span className="text-[color:var(--t-accent-2)]">Seen</span>}
          {message.isOwn && !message.deleted && (
            <button className="hidden items-center gap-1 text-[#8b8b9e] hover:text-rose-300 group-hover:flex" onClick={onDelete}>
              <Trash2 size={10} /> delete
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function NewChatModal({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const [value, setValue] = useState("");
  const [title, setTitle] = useState("");
  const [creators, setCreators] = useState<Creator[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    apiJson<{ creators: Creator[] }>("/api/community/suggested")
      .then((data) => setCreators(data.creators.slice(0, 5)))
      .catch(() => undefined);
  }, []);

  async function create(handleOverride?: string) {
    const raw = handleOverride ?? value;
    const handles = raw
      .split(/[\s,]+/)
      .map((item) => item.replace(/^@/, "").toLowerCase().trim())
      .filter(Boolean);
    if (handles.length === 0) {
      setError("Type an @handle first.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const data = await apiJson<{ threadId: string }>("/api/messages/threads", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ handles, title: handles.length > 1 ? title : undefined }),
      });
      onCreated(data.threadId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start the conversation.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[85] flex items-start justify-center px-4 pt-[12vh]">
      <button className="absolute inset-0 bg-black/75 backdrop-blur-sm" aria-label="Close" onClick={onClose} />
      <div className="glass relative z-10 w-full max-w-md rounded-2xl p-5">
        <div className="flex items-center justify-between">
          <h2 className="display text-lg">New conversation</h2>
          <button className="icon-btn h-8 w-8" onClick={onClose} aria-label="Close">
            <X size={15} />
          </button>
        </div>
        <p className="mt-1.5 text-[0.76rem] text-[#8b8b9e]">One handle starts a DM. Separate handles with commas to make a group.</p>
        <input
          autoFocus
          className="input mt-3"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder="@handle, @another"
        />
        <input
          className="input mt-2"
          value={title}
          onChange={(event) => setTitle(event.target.value.slice(0, 60))}
          placeholder="Group name (optional)"
        />
        {error && <p className="mt-2 text-[0.74rem] text-rose-300">{error}</p>}
        <button className="btn btn-primary mt-3 w-full" onClick={() => void create()} disabled={busy}>
          {busy ? <Loader2 size={14} className="animate-spin" /> : <MessageSquare size={14} />} Open conversation
        </button>

        {creators.length > 0 && (
          <div className="mt-4">
            <p className="eyebrow">Recently active</p>
            <div className="mt-2 space-y-1">
              {creators.map((creator) => (
                <button
                  key={creator.handle}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-white/[0.05]"
                  onClick={() => void create(creator.handle)}
                >
                  <Avatar src={creator.avatarUrl} name={creator.displayName} size={26} />
                  <span className="text-[0.76rem]">{creator.displayName}</span>
                  <span className="text-[0.66rem] text-[#717286]">@{creator.handle}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
