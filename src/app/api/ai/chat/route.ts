import { getSessionUser } from "@/lib/auth";
import {
  AiError,
  ROLE_SYSTEMS,
  assertSafeThread,
  clearMessages,
  getConnection,
  getMessages,
  isRoleId,
  jsonError,
  rateLimit,
  resolveActiveConnection,
  saveMessage,
} from "@/lib/ai";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

type Incoming = { role?: unknown; content?: unknown };

function parseMessages(input: unknown): { role: "user" | "assistant"; content: string }[] {
  if (!Array.isArray(input)) throw new AiError("Send a list of messages.", 400);
  const cleaned = input.slice(-30).map((raw) => {
    const item = raw as Incoming;
    const role = item.role === "assistant" ? "assistant" : item.role === "user" ? "user" : null;
    const content = typeof item.content === "string" ? item.content.trim() : "";
    if (!role || !content) return null;
    return { role, content: content.slice(0, 12_000) };
  });
  if (cleaned.some((item) => item === null)) throw new AiError("A message is missing its role or text.", 400);
  const messages = cleaned as { role: "user" | "assistant"; content: string }[];
  if (!messages.length) throw new AiError("Write a message first.", 400);
  return messages;
}

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Sign in to use AI Studio." }, { status: 401 });
  const url = new URL(request.url);
  const thread = assertSafeThread(url.searchParams.get("thread"));
  return Response.json({ messages: await getMessages(user.id, thread) });
}

export async function DELETE(request: Request) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Sign in to use AI Studio." }, { status: 401 });
  const url = new URL(request.url);
  const thread = assertSafeThread(url.searchParams.get("thread"));
  await clearMessages(user.id, thread);
  return Response.json({ ok: true });
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Sign in to use AI Studio." }, { status: 401 });
  const limited = rateLimit(`chat:${user.id}`, 30, 5 * 60_000);
  if (!limited.ok) {
    return Response.json({ error: `Slow down. Try again in ${limited.retryAfter} seconds.` }, { status: 429 });
  }

  try {
    const body = (await request.json()) as {
      connectionId?: unknown;
      role?: unknown;
      thread?: unknown;
      messages?: unknown;
    };
    const thread = assertSafeThread(body.thread);
    const role = isRoleId(body.role) ? body.role : "assistant";
    const messages = parseMessages(body.messages);
    const connection =
      typeof body.connectionId === "string" && body.connectionId
        ? await getConnection(user.id, body.connectionId)
        : await resolveActiveConnection(user.id);
    if (!connection) {
      return Response.json(
        { error: "No model is connected. Add an OpenAI-compatible endpoint in Connections first." },
        { status: 409 },
      );
    }

    const system = ROLE_SYSTEMS[role].system;
    const providerMessages = [{ role: "system" as const, content: system }, ...messages];
    const lastUser = [...messages].reverse().find((message) => message.role === "user");

    const providerRequest = fetch(`${connection.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "text/event-stream",
        ...(connection.apiKey ? { authorization: `Bearer ${connection.apiKey}` } : {}),
      },
      body: JSON.stringify({
        model: connection.model,
        messages: providerMessages,
        stream: true,
        temperature: 0.8,
      }),
      signal: AbortSignal.timeout(280_000),
      cache: "no-store",
    });

    const upstream = await providerRequest.catch((error: unknown) => {
      throw new AiError(
        `Could not reach ${connection.label}: ${error instanceof Error ? error.message : "network error"}`,
        502,
      );
    });

    if (!upstream.ok) {
      const detail = (await upstream.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 240);
      throw new AiError(`The model endpoint refused the request (${upstream.status}). ${detail}`.trim(), upstream.status);
    }

    if (lastUser) await saveMessage(user.id, thread, "user", lastUser.content);

    const contentType = upstream.headers.get("content-type") ?? "";
    const encoder = new TextEncoder();

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        let full = "";
        let finished = false;
        const send = (payload: Record<string, unknown>) => {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
        };
        try {
          if (contentType.includes("application/json")) {
            const json = (await upstream.json()) as unknown;
            const text = readContent(json);
            if (!text) throw new Error("The model returned no text.");
            full = text;
            send({ type: "delta", text });
          } else if (upstream.body) {
            const reader = upstream.body.getReader();
            const decoder = new TextDecoder();
            let buffer = "";
            while (!finished) {
              const { value, done } = await reader.read();
              if (done) break;
              buffer += decoder.decode(value, { stream: true });
              const lines = buffer.split("\n");
              buffer = lines.pop() ?? "";
              for (const rawLine of lines) {
                const line = rawLine.trim();
                if (!line.startsWith("data:")) continue;
                const payload = line.slice(5).trim();
                if (payload === "[DONE]") {
                  finished = true;
                  break;
                }
                try {
                  const json = JSON.parse(payload) as unknown;
                  const delta = readDelta(json);
                  if (delta) {
                    full += delta;
                    send({ type: "delta", text: delta });
                  }
                } catch {
                  // Providers sometimes send keep-alive comments. Ignore only invalid JSON.
                }
              }
            }
            await reader.cancel().catch(() => undefined);
          } else {
            throw new Error("The model returned an empty stream.");
          }

          if (!full.trim()) {
            send({ type: "error", message: "The model returned no text. Check the model id and endpoint." });
          } else {
            await saveMessage(user.id, thread, "assistant", full);
            send({ type: "done", chars: full.length });
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : "The stream stopped unexpectedly.";
          if (full.trim()) {
            await saveMessage(user.id, thread, "assistant", full);
            send({ type: "error", message: `${message} Partial answer kept.` });
          } else {
            send({ type: "error", message });
          }
        } finally {
          controller.enqueue(encoder.encode("data: [DONE]\n\n"));
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        "content-type": "text/event-stream; charset=utf-8",
        "cache-control": "no-cache, no-transform",
        connection: "keep-alive",
        "x-accel-buffering": "no",
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}

function readDelta(json: unknown): string {
  const data = json as {
    choices?: { delta?: { content?: string | { text?: string }[] }; message?: { content?: string }; text?: string }[];
  };
  const content = data.choices?.[0]?.delta?.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) return content.map((part) => part?.text ?? "").join("");
  return "";
}

function readContent(json: unknown): string {
  const data = json as {
    choices?: { message?: { content?: string | { text?: string }[] }; text?: string }[];
    content?: string;
    response?: string;
  };
  const message = data.choices?.[0]?.message?.content;
  if (typeof message === "string") return message;
  if (Array.isArray(message)) return message.map((part) => part?.text ?? "").join("");
  if (typeof data.choices?.[0]?.text === "string") return data.choices[0].text;
  if (typeof data.content === "string") return data.content;
  if (typeof data.response === "string") return data.response;
  return "";
}
