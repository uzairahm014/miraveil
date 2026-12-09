# Connect a model to Miraveil

Miraveil speaks the OpenAI chat-completions API. It does not ship a model and it does
not mark a paid API as free. You choose an endpoint.

Everything in AI Studio is free during the beta. You may still pay a cloud provider
if you choose one; that payment goes to them, not to Miraveil.

## 1. Get a model

### Ollama — free and local (recommended)

1. Download Ollama for Windows or macOS from <https://ollama.com/download>.
2. Open a terminal and pull a model. These are popular and small enough for 8–16 GB
   of VRAM or system memory:

   | Model | Command | Size (about) | Licence |
   | --- | --- | --- | --- |
   | Llama 3.2 3B | `ollama pull llama3.2:3b` | 2 GB | Meta Llama licence |
   | Qwen 2.5 7B | `ollama pull qwen2.5:7b` | 4.7 GB | Apache 2.0 |
   | Mistral 7B | `ollama pull mistral:7b` | 4.1 GB | Apache 2.0 |
   | Gemma 2 2B | `ollama pull gemma2:2b` | 1.6 GB | Gemma licence |
   | Phi-4 mini | `ollama pull phi4-mini` | 2.5 GB | MIT |

   Model downloads are free. Check each model's licence before commercial use.
3. Start the server if it is not already running:

   ```bash
   ollama serve
   ```

4. The OpenAI-compatible base URL is `http://127.0.0.1:11434/v1`.
5. Test it: `curl http://127.0.0.1:11434/v1/models`.

### LM Studio — free and local

1. Install from <https://lmstudio.ai>.
2. Download a model in the app, open the **Developer** / local server tab and start it.
3. Base URL: `http://127.0.0.1:1234/v1`. Copy the model id shown in the server tab.

### llama.cpp — free and local

1. Build or download `llama-server` from <https://github.com/ggml-org/llama.cpp>.
2. Run a GGUF model:

   ```bash
   llama-server -m model.gguf --port 8080
   ```

3. Base URL: `http://127.0.0.1:8080/v1`.

### Cloud — your own key

Any OpenAI-compatible endpoint works: OpenAI, Groq, Together, OpenRouter, Mistral,
a hosted vLLM server, and so on. These are usually **paid** by the provider. Add the
base URL, model id and key in Miraveil. Miraveil never labels them free.

## 2. Connect it

1. Open `/ai` and choose **Connections**.
2. Pick the provider type, or type a custom base URL.
3. Enter a name, the model id and an optional key.
4. Press **Save connection**.
5. Press **Test**. You will see the real HTTP status, latency in milliseconds and the
   model list the endpoint reports. A failure is shown as a failure.

## 3. Select it

- The first connection becomes active automatically.
- Press **Use** on another connection to switch.
- In Chat, use the model dropdown to send one conversation to another connection.
- Press **Test** again after changing a model id.

## 4. Use it

- **Chat**: choose a role, type, send. Streaming text is saved to your account.
- **Tasks & agents**: describe a goal. The model writes a 3–6 step plan. Press
  **Run next** or **Run all**. Steps that need your computer are skipped and labelled.
- **Image studio**: does not need a model. It uses Pollinations and is free.
- **Companion**: if a model is active, her replies use it with her persona. Without
  one she uses labelled scripted lines.

## 5. Keys and storage

- Keys are encrypted with AES-256-GCM on the server.
- The key file is `data/ai-secret.key` unless `AFTERHOUR_SECRET` is set.
- No key is returned to the browser or written to a log.
- Remove a connection to delete its stored key.

Set a stable secret in production:

```bash
AFTERHOUR_SECRET="a long random string at least 12 characters"
```

If this value changes, old stored keys cannot be decrypted; remove and re-add the
connection.

## 6. Public deployments

The endpoint URL is fetched by the server, which is what makes local Ollama work.
On a public deployment, set:

```bash
AFTERHOUR_ALLOW_LOCAL_AI=0
```

This refuses localhost and private-range endpoints. Link-local metadata addresses
are always blocked. Without this setting, a signed-in user could ask the server to
probe internal addresses.

## 7. Disconnect

- **Connections → trash icon** removes one connection and its key.
- Clearing the conversation deletes saved chat messages for that thread.
- Removing the key does not remove your model; it only removes access from Miraveil.

## 8. Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `fetch failed` / ECONNREFUSED | Server not running | Start Ollama/LM Studio/llama.cpp |
| HTTP 404 | Wrong base URL or model id | Include `/v1`; copy the exact model id |
| HTTP 401/403 | Bad or missing key | Re-enter the key; local models often need none |
| Test works, chat is slow | Model too large for the machine | Use a 2B–7B model or a smaller quantisation |
| `The model returned no text` | The endpoint is not OpenAI-compatible | Use an OpenAI-compatible server |
| Images fail | Public image service busy | Try again; the failure is shown honestly |

## 9. Image generation

- Free, no key: Pollinations (`https://image.pollinations.ai`).
- 120 images per account per day, 8 per minute.
- Maximum useful size 1536 px on the long edge.
- Safe mode is always on. Sexual content involving minors, explicit content,
  real-person deepfakes and graphic gore are rejected. **Uncensored generation is
  not offered.**
- Generated files are stored in `public/generated/` for this local install. On a
  serverless deployment, use object storage to keep them.

## 10. Companion

1. Open `/ai/companion`.
2. Create a name, personality, look, room and interests.
3. Talk, feed, play, rest or study.
4. Needs and the "while you were away" summary use saved timestamps. No process runs
   in the background, and the page states that.
5. With a model connected, her replies come from it. Without one, scripted lines are
   labelled "Scripted line — not AI-generated".

## 11. Local approved-command agent

```bash
node agent/miraveil-agent.mjs --list
node agent/miraveil-agent.mjs --run typecheck
node agent/miraveil-agent.mjs --read package.json
```

It is a fixed allowlist with typed confirmation for writes. It cannot control apps,
the mouse or the screen. See `agent/README.md`.
