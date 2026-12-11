"use client";

import Link from "next/link";
import { useState } from "react";
import {
  AlertTriangle,
  Check,
  Cpu,
  KeyRound,
  Loader2,
  Plug,
  RefreshCw,
  Trash2,
  Wifi,
  X,
} from "lucide-react";
import { CONNECTION_PRESETS, jsonFetch } from "./client-data";
import type { Connection, Health } from "./types";

export default function ConnectionsPanel({
  signedIn,
  connections,
  activeId,
  onChanged,
}: {
  signedIn: boolean;
  connections: Connection[];
  activeId: string | null;
  onChanged: () => void | Promise<void>;
}) {
  const [kind, setKind] = useState<string>("ollama");
  const preset = CONNECTION_PRESETS.find((item) => item.id === kind) ?? CONNECTION_PRESETS[0];
  const [label, setLabel] = useState("Ollama (local)");
  const [baseUrl, setBaseUrl] = useState<string>(preset.baseUrl);
  const [model, setModel] = useState<string>(preset.model);
  const [apiKey, setApiKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [health, setHealth] = useState<Record<string, Health>>({});
  const [testing, setTesting] = useState<string | null>(null);
  const [updatingModel, setUpdatingModel] = useState<string | null>(null);

  function chooseKind(nextId: string) {
    const next = CONNECTION_PRESETS.find((item) => item.id === nextId) ?? CONNECTION_PRESETS[0];
    setKind(nextId);
    setBaseUrl(next.baseUrl);
    setModel(next.model);
    setLabel(next.label === "Ollama" ? "Ollama (local)" : next.label);
    setApiKey("");
    setError(null);
    setNotice(null);
  }

  async function addConnection(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await jsonFetch("/api/ai/connections", {
        method: "POST",
        body: JSON.stringify({ label, kind, baseUrl, model, apiKey: apiKey || undefined }),
      });
      setNotice("Connection saved. Press Test to check the endpoint.");
      setApiKey("");
      await onChanged();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save the connection.");
    } finally {
      setBusy(false);
    }
  }

  async function test(id: string) {
    setTesting(id);
    setError(null);
    try {
      const data = await jsonFetch<{ health: Health }>(`/api/ai/connections/${id}/test`, { method: "POST" });
      setHealth((prev) => ({ ...prev, [id]: data.health }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The test failed.");
    } finally {
      setTesting(null);
    }
  }

  async function makeActive(id: string) {
    try {
      await jsonFetch("/api/ai/active", { method: "POST", body: JSON.stringify({ connectionId: id }) });
      await onChanged();
      setNotice("Active model switched.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not switch model.");
    }
  }

  async function changeModel(id: string, value: string) {
    if (!value) return;
    setUpdatingModel(id);
    try {
      const data = await jsonFetch<{ connection: Connection }>(`/api/ai/connections/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ model: value }),
      });
      setNotice(`Model set to ${data.connection.model}.`);
      await onChanged();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not change the model.");
    } finally {
      setUpdatingModel(null);
    }
  }

  async function remove(id: string, name: string) {
    if (!window.confirm(`Remove "${name}"? The stored key is deleted too.`)) return;
    try {
      await jsonFetch(`/api/ai/connections/${id}`, { method: "DELETE" });
      await onChanged();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not remove the connection.");
    }
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[380px_1fr]">
      <section className="panel h-fit p-5">
        <div className="flex items-center gap-2">
          <Plug size={16} style={{ color: "var(--t-accent-2)" }} />
          <h2 className="text-sm font-medium">Add a model</h2>
        </div>
        <p className="mt-1.5 text-[0.75rem] leading-relaxed text-[#8b8b9e]">
          The server calls your endpoint. API keys are encrypted with AES-256-GCM and never sent back to this page.
        </p>

        {!signedIn ? (
          <div className="mt-5 rounded-xl border border-white/[0.08] p-4">
            <p className="text-sm">Sign in to add a model.</p>
            <Link href="/login" className="btn btn-primary btn-sm mt-3">
              Sign in
            </Link>
          </div>
        ) : (
          <form className="mt-5 space-y-3" onSubmit={addConnection}>
            <div>
              <label htmlFor="kind">Provider type</label>
              <select id="kind" className="select mt-1.5 w-full" value={kind} onChange={(event) => chooseKind(event.target.value)}>
                {CONNECTION_PRESETS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="label">Name</label>
              <input id="label" className="input mt-1.5" value={label} onChange={(event) => setLabel(event.target.value)} maxLength={48} required />
            </div>
            <div>
              <label htmlFor="baseUrl">Base URL</label>
              <input
                id="baseUrl"
                className="input mt-1.5 font-mono text-[0.78rem]"
                value={baseUrl}
                onChange={(event) => setBaseUrl(event.target.value)}
                placeholder="http://127.0.0.1:11434/v1"
                required
              />
            </div>
            <div>
              <label htmlFor="model">Model id</label>
              <input
                id="model"
                className="input mt-1.5 font-mono text-[0.78rem]"
                value={model}
                onChange={(event) => setModel(event.target.value)}
                placeholder="llama3.2:3b"
                required
              />
            </div>
            <div>
              <label htmlFor="apiKey" className="flex items-center gap-1.5">
                <KeyRound size={12} /> API key {preset.keyNeeded ? "(required for this provider)" : "(optional)"}
              </label>
              <input
                id="apiKey"
                type="password"
                autoComplete="off"
                className="input mt-1.5 font-mono text-[0.78rem]"
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value)}
                placeholder={preset.keyNeeded ? "sk-…" : "not needed for local models"}
              />
              <p className="mt-1 text-[0.68rem] text-[#6f7083]">Leave empty to keep local access keyless.</p>
            </div>

            {error && (
              <p className="flex items-start gap-2 rounded-lg border border-rose-400/25 bg-rose-400/[0.06] p-2.5 text-[0.74rem] text-rose-200">
                <AlertTriangle size={14} className="mt-0.5 shrink-0" /> {error}
              </p>
            )}
            {notice && (
              <p className="flex items-start gap-2 rounded-lg border border-emerald-400/20 bg-emerald-400/[0.06] p-2.5 text-[0.74rem] text-emerald-200">
                <Check size={14} className="mt-0.5 shrink-0" /> {notice}
              </p>
            )}

            <button className="btn btn-primary w-full" disabled={busy}>
              {busy ? <Loader2 size={15} className="animate-spin" /> : <Plug size={15} />}
              Save connection
            </button>
          </form>
        )}

        <div className="mt-6 space-y-3 border-t border-white/[0.07] pt-4 text-[0.73rem] leading-relaxed text-[#8b8b9e]">
          <p className="eyebrow">Quick start</p>
          <div>
            <p className="text-white">Ollama — local, no key</p>
            <code className="mt-1 block rounded-lg bg-black/40 px-2.5 py-2 font-mono text-[0.68rem] text-[#cfcfe0]">
              ollama pull llama3.2:3b
              <br />
              ollama serve
            </code>
            <p className="mt-1">Base URL: http://127.0.0.1:11434/v1</p>
          </div>
          <div>
            <p className="text-white">LM Studio</p>
            <p>Start the local server. Base URL: http://127.0.0.1:1234/v1</p>
          </div>
          <div>
            <p className="text-white">llama.cpp</p>
            <code className="mt-1 block rounded-lg bg-black/40 px-2.5 py-2 font-mono text-[0.68rem] text-[#cfcfe0]">
              llama-server -m model.gguf --port 8080
            </code>
            <p className="mt-1">Base URL: http://127.0.0.1:8080/v1</p>
          </div>
          <p>{preset.hint}</p>
        </div>
      </section>

      <section>
        <div className="section-head">
          <h2>Your models</h2>
          <span className="text-[0.7rem] text-[#6f7083]">{connections.length} saved</span>
        </div>

        {connections.length === 0 ? (
          <div className="panel flex flex-col items-center p-10 text-center">
            <span className="grid h-12 w-12 place-items-center rounded-full border border-white/10">
              <Cpu size={20} className="text-[#8b8b9e]" />
            </span>
            <p className="mt-4 text-sm">No model connected yet.</p>
            <p className="mt-1 max-w-sm text-[0.75rem] leading-relaxed text-[#8b8b9e]">
              Add a local Ollama endpoint with no key, or any OpenAI-compatible cloud endpoint with your own key. Until
              then, chat will show a setup state — it will not invent answers.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {connections.map((connection) => {
              const result = health[connection.id];
              const isActive = connection.id === activeId;
              return (
                <article key={connection.id} className="panel p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate text-sm font-medium">{connection.label}</h3>
                        <span className="chip">{connection.kind}</span>
                        {connection.hasKey && (
                          <span className="chip">
                            <KeyRound size={10} /> key stored
                          </span>
                        )}
                        {isActive && <span className="chip chip-accent">Active</span>}
                      </div>
                      <p className="mt-1.5 break-all font-mono text-[0.7rem] text-[#8b8b9e]">{connection.baseUrl}</p>
                      <p className="mt-0.5 font-mono text-[0.7rem] text-[#b9b9c9]">{connection.model}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {!isActive && (
                        <button className="btn btn-sm" onClick={() => void makeActive(connection.id)}>
                          Use
                        </button>
                      )}
                      <button className="btn btn-sm" onClick={() => void test(connection.id)} disabled={testing === connection.id}>
                        {testing === connection.id ? <Loader2 size={13} className="animate-spin" /> : <Wifi size={13} />}
                        Test
                      </button>
                      <button
                        className="icon-btn h-8 w-8"
                        onClick={() => void remove(connection.id, connection.label)}
                        aria-label={`Remove ${connection.label}`}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>

                  {result && (
                    <div className="mt-3 rounded-xl border border-white/[0.07] bg-black/20 p-3 text-[0.73rem]">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="inline-flex items-center gap-1 font-medium"
                          style={{ color: result.ok ? "#6ee7b7" : "#fda4af" }}
                        >
                          {result.ok ? <Check size={13} /> : <X size={13} />}
                          {result.ok ? "Reachable" : "Unreachable"}
                        </span>
                        <span className="text-[#6f7083]">
                          HTTP {result.status || "—"} · {result.latencyMs} ms
                        </span>
                      </div>
                      <p className="mt-1.5 text-[#9a9ab0]">{result.message}</p>
                      {result.models.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap items-center gap-2">
                          <span className="text-[#6f7083]">Switch model:</span>
                          <select
                            className="select max-w-full"
                            value={connection.model}
                            disabled={updatingModel === connection.id}
                            onChange={(event) => void changeModel(connection.id, event.target.value)}
                            aria-label="Choose model"
                          >
                            {!result.models.includes(connection.model) && <option value={connection.model}>{connection.model}</option>}
                            {result.models.map((name) => (
                              <option key={name} value={name}>
                                {name}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                      {(result.models.length === 0 || !result.ok) && (
                        <p className="mt-2 flex items-center gap-1.5 text-[0.68rem] text-[#6f7083]">
                          <RefreshCw size={11} /> The model id can still be typed by hand. Test again after a fix.
                        </p>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
