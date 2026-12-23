import { getSessionUser } from "@/lib/auth";
import { AiError, jsonError } from "@/lib/ai";
import { deleteHistory, listHistory, saveHistory } from "@/lib/intel";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const APPS = new Set(["intelligence", "detective", "scene", "psychology"]);

function appParam(value: string | null): string {
  const app = String(value ?? "");
  if (!APPS.has(app)) throw new AiError("Unknown app.", 400);
  return app;
}

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Sign in to view saved results." }, { status: 401 });
  try {
    const app = appParam(new URL(request.url).searchParams.get("app"));
    return Response.json({ items: await listHistory(user.id, app) });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Sign in to save results." }, { status: 401 });
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const app = appParam(typeof body.app === "string" ? body.app : null);
    const title = typeof body.title === "string" ? body.title.trim() : "";
    if (!title) throw new AiError("A saved item needs a title.", 400);
    const item = await saveHistory(user.id, app, {
      kind: typeof body.kind === "string" ? body.kind : "result",
      title,
      subtitle: typeof body.subtitle === "string" ? body.subtitle : "",
      payload: body.payload,
    });
    return Response.json({ item });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(request: Request) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Sign in to delete saved results." }, { status: 401 });
  try {
    const url = new URL(request.url);
    const app = appParam(url.searchParams.get("app"));
    const id = String(url.searchParams.get("id") ?? "");
    if (!id) throw new AiError("Missing item id.", 400);
    const removed = await deleteHistory(user.id, app, id);
    return Response.json({ ok: removed });
  } catch (error) {
    return jsonError(error);
  }
}
