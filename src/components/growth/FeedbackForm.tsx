"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Send } from "lucide-react";

const KINDS = [
  { id: "feedback", label: "General feedback" },
  { id: "feature", label: "Feature request" },
  { id: "bug", label: "Bug report" },
  { id: "beta", label: "Beta tester" },
];

export default function FeedbackForm() {
  const router = useRouter();
  const [kind, setKind] = useState("feedback");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/growth/feedback", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind, subject, body }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "That did not send. Try again.");
        return;
      }
      setMessage("Sent. The owner can read it in the growth desk.");
      setSubject("");
      setBody("");
      router.refresh();
    } catch {
      setError("Network error. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="panel space-y-3 p-4">
      <label className="block text-[0.72rem] text-[#c2c2d4]">
        Type
        <select
          value={kind}
          onChange={(event) => setKind(event.target.value)}
          className="mt-1 w-full rounded-xl border border-white/10 bg-[#0b0b13] px-3 py-2 text-[0.8rem] text-white"
        >
          {KINDS.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-[0.72rem] text-[#c2c2d4]">
        Subject
        <input
          value={subject}
          onChange={(event) => setSubject(event.target.value)}
          required
          minLength={3}
          maxLength={120}
          className="mt-1 w-full rounded-xl border border-white/10 bg-[#0b0b13] px-3 py-2 text-[0.8rem] text-white"
          placeholder="One clear line"
        />
      </label>
      <label className="block text-[0.72rem] text-[#c2c2d4]">
        Message
        <textarea
          value={body}
          onChange={(event) => setBody(event.target.value)}
          required
          minLength={10}
          maxLength={4000}
          rows={5}
          className="mt-1 w-full rounded-xl border border-white/10 bg-[#0b0b13] px-3 py-2 text-[0.8rem] text-white"
          placeholder="What happened, or what do you want next?"
        />
      </label>
      <button type="submit" disabled={busy} className="btn btn-primary">
        {busy ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} Send
      </button>
      {message && <p className="text-[0.74rem] text-emerald-300">{message}</p>}
      {error && <p className="text-[0.74rem] text-red-300">{error}</p>}
    </form>
  );
}
