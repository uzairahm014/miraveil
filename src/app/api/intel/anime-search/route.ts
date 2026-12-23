import { getSessionUser } from "@/lib/auth";
import { jsonError } from "@/lib/ai";
import { searchAnimeTitles } from "@/lib/intel";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 });
  try {
    const q = (new URL(request.url).searchParams.get("q") ?? "").trim();
    if (q.length < 2) return Response.json({ results: [] });
    return Response.json({ results: await searchAnimeTitles(q, 7) });
  } catch (error) {
    return jsonError(error);
  }
}
