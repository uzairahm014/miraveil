export const CONNECTION_PRESETS = [
  {
    id: "ollama",
    label: "Ollama",
    baseUrl: "http://127.0.0.1:11434/v1",
    model: "llama3.2:3b",
    hint: "Free and local. Install Ollama, then run: ollama pull llama3.2:3b",
    keyNeeded: false,
  },
  {
    id: "lmstudio",
    label: "LM Studio",
    baseUrl: "http://127.0.0.1:1234/v1",
    model: "",
    hint: "Start the LM Studio local server. Copy the model id from its server tab.",
    keyNeeded: false,
  },
  {
    id: "llamacpp",
    label: "llama.cpp",
    baseUrl: "http://127.0.0.1:8080/v1",
    model: "",
    hint: "Run llama-server with a GGUF model. It exposes an OpenAI-compatible /v1 endpoint.",
    keyNeeded: false,
  },
  {
    id: "cloud",
    label: "Cloud API",
    baseUrl: "",
    model: "",
    hint: "Any OpenAI-compatible cloud endpoint. It is paid by that provider, not by Miraveil. Add your own key.",
    keyNeeded: true,
  },
  {
    id: "custom",
    label: "Custom",
    baseUrl: "",
    model: "",
    hint: "Another OpenAI-compatible server. Include the /v1 path if your server needs it.",
    keyNeeded: false,
  },
] as const;

export const INTERESTS = [
  "night drives",
  "lo-fi",
  "ramen",
  "manga",
  "arcades",
  "rain",
  "photography",
  "cooking",
  "space",
  "ghost stories",
  "skateboarding",
  "music",
] as const;

export async function jsonFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      ...(init?.body ? { "content-type": "application/json" } : {}),
      ...(init?.headers ?? {}),
    },
  });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok) {
    const message =
      data && typeof data === "object" && "error" in data && typeof (data as { error?: unknown }).error === "string"
        ? (data as { error: string }).error
        : `Request failed (${res.status}).`;
    throw new Error(message);
  }
  return data as T;
}
