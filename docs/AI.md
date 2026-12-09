# AI Studio and Companion — status

Miraveil does not run a language model for you. It connects to a model you choose,
proxies it server-side and keeps your keys encrypted. Without a connection, the chat
stays empty and says so. There are no canned "AI" answers.

Everything is free during the beta. There is no paywall in this module.

## Status

| Feature | State | Notes |
| --- | --- | --- |
| Connect OpenAI-compatible endpoint | **Implemented, not fully tested** | Ollama, LM Studio, llama.cpp, cloud. Tested by typecheck and code path; no live model was connected in this build. |
| AES-256-GCM key storage | **Implemented** | `data/ai-secret.key` or `AFTERHOUR_SECRET`. Keys never return to the browser. |
| Health check + latency + model list | **Implemented** | Calls `{baseUrl}/models` with a 10s timeout and shows the real result. |
| Streaming chat (SSE) | **Implemented, not fully tested** | Server proxy with streaming, saved history, stop, clear. Needs a real endpoint to test. |
| Role agents | **Implemented** | 8 roles as system prompts. Roles are presets, not separate processes. |
| Task runner | **Implemented, partially tested** | A model writes a JSON plan; steps run one at a time and every log/failure is visible. Computer steps are skipped, never simulated. |
| Image generation | **Implemented and live** | Pollinations public API, server proxy, saved files. Tested with a real request. Free. |
| Safety blocklist | **Implemented** | Blocks sexual content involving minors, explicit/nude content, real-person deepfakes and graphic gore before the request leaves the server. |
| Companion creation and persistence | **Implemented** | Name, personality, hair, colours, room, interests, needs, routine, bond. Stored in hosted PostgreSQL. |
| Companion chat | **Implemented** | Uses your connected model with the persona. With no model it uses **scripted** lines, labelled as scripted. |
| "While you were away" | **Implemented** | Computed from saved timestamps. No background process runs and the UI says so. |
| Voice conversation | **Coming soon** | No speech recognition or TTS is included. Not faked. |
| Live web research | **Blocked** | No browsing tool is wired to this chat. The research role does not invent sources. |
| Browser computer control | **Blocked by design** | A web page cannot drive your desktop here. A limited local CLI covers approved commands. |
| Local approved-command agent | **Implemented** | `agent/miraveil-agent.mjs`, fixed allowlist, typed confirmation for writes. |

## Architecture

```
Browser (src/app/ai/**)
  │  fetch, SSE
  ▼
Next.js route handlers (src/app/api/ai/**, src/app/api/images/**)
  │  auth cookie → user
  │  rate limit (in-memory)
  │  decrypt key (server only)
  ▼
Your OpenAI-compatible endpoint        Pollinations image API
  │                                      │
  └── response stream                    └── JPEG bytes → public/generated/
```

- Tables: `ai_connections`, `ai_messages`, plus module-owned `ai_secrets`,
  `ai_preferences`, `ai_tasks`; `image_jobs`; `companions`.
- API keys are encrypted with AES-256-GCM. The encryption key comes from
  `AFTERHOUR_SECRET` (hashed) or a generated `data/ai-secret.key` with mode 0600.
- Image files are stored in `public/generated/` and recorded in `image_jobs`.
- The daily image allowance is 120 per account. Requests are also limited to 8 per
  minute. Chat is 30 messages per 5 minutes. These limits protect the free services.

## API

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/ai/connections` | List connections and the active one |
| POST | `/api/ai/connections` | Add a connection |
| PATCH/DELETE | `/api/ai/connections/{id}` | Change or remove one |
| POST | `/api/ai/connections/{id}/test` | Real health check |
| POST | `/api/ai/active` | Choose the active connection |
| GET/POST/DELETE | `/api/ai/chat?thread=studio` | History, streaming chat, clear |
| GET/POST | `/api/ai/tasks` | List plans, make a plan |
| GET/POST | `/api/ai/tasks/{id}` | Read a plan, run one step |
| GET/POST | `/api/ai/companion` | Load/create/act/talk/reset |
| GET/POST | `/api/images/generate` | Allowance and history, generate |

All routes require a signed-in session except the page shells.

## Security notes

- The server fetches the endpoint you enter. This is required for local Ollama.
  Private and local addresses are blocked when `AFTERHOUR_ALLOW_LOCAL_AI=0`.
  **Set that on a public deployment** unless you intend to allow internal targets.
- Link-local metadata addresses are always blocked.
- Uploaded files are not accepted by this module. Image prompts are text only.
- Prompts and answers are stored in your account. Other users cannot read them.
- The local CLI cannot take arbitrary shell strings. It refuses paths outside the
  project and blocks writes to `.git`, `node_modules`, `data` and `.env*`.

## What was tested

- `npx tsc --noEmit` for this module (clean at hand-off).
- A real Pollinations request at 1024×1536 returned a JPEG.
- `agent/miraveil-agent.mjs --list`, `--read` and `--run typecheck` were exercised.
- Not tested: a live chat stream, tool use against a real Ollama model, image quota
  across multiple accounts, and the companion with a connected model. These need an
  endpoint (see `AI_SETUP.md`).

## Known limits

1. The chat has no web access, file writes or screen access. It is a text model in a
   browser, proxied by your server.
2. Roles do not run in parallel. The task runner is sequential and starts only when
   you press Run.
3. Image generation depends on a free public service. It can be slow, busy or down.
   A failure is shown as a failure.
4. Companion replies without a model are scripted, not generated. The label says so.
5. Rate limits are per process. A multi-instance deployment needs a shared store.
