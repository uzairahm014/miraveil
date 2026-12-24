export type Connection = {
  id: string;
  label: string;
  kind: string;
  baseUrl: string;
  model: string;
  hasKey: boolean;
  createdAt: string;
};

export type Health = {
  ok: boolean;
  status: number;
  latencyMs: number;
  models: string[];
  message: string;
  endpoint: string;
};

export type ChatMessage = {
  id?: string;
  role: "user" | "assistant";
  content: string;
  error?: boolean;
};

export type TaskStep = {
  title: string;
  detail: string;
  kind: "analysis" | "code" | "copy" | "command";
  requiresComputer: boolean;
  status: "pending" | "running" | "done" | "skipped" | "failed";
  result?: string;
};

export type Task = {
  id: string;
  role: string;
  goal: string;
  status: string;
  steps: TaskStep[];
  logs: { at: string; text: string }[];
  createdAt: string;
  updatedAt: string;
};

export type ImageJob = {
  id: string;
  prompt: string;
  status: string;
  url: string | null;
  error: string | null;
  created_at: string;
};

export type GeneratedImage = { url: string; prompt: string; width: number; height: number; createdAt: string };

export const CHAT_ROLES = [
  { id: "assistant", label: "Assistant", detail: "Everyday help, no tools." },
  { id: "research", label: "Research", detail: "Synthesis from text you supply. No live web." },
  { id: "coding", label: "Coding", detail: "TypeScript, Node and debugging." },
  { id: "web", label: "Web dev", detail: "React, CSS and accessible UI." },
  { id: "creative", label: "Creative", detail: "Edits, titles and art direction." },
  { id: "video", label: "Video editing", detail: "Timeline, keyframes and export." },
  { id: "files", label: "File management", detail: "Naming and folders. You run the commands." },
  { id: "game", label: "Game dev", detail: "Miraveil Worlds and Three.js design." },
] as const;

export const ASPECTS = [
  { id: "square", label: "1:1", hint: "Post" },
  { id: "portrait", label: "3:4", hint: "Wallpaper" },
  { id: "landscape", label: "4:3", hint: "Desktop" },
  { id: "wide", label: "16:9", hint: "Cinematic" },
] as const;

export const STYLE_PRESETS = [
  "cinematic anime key art, neon rim light",
  "soft watercolour, night palette",
  "90s cel animation, film grain",
  "dark cyberpunk city, volumetric fog",
  "minimal poster design, high contrast",
] as const;
