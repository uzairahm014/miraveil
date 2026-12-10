import { requireUser } from "@/lib/auth";
import { jsonError } from "@/lib/community";
import { getNotificationPreferences, saveNotificationPreferences, type NotificationPreferences } from "@/lib/notifications";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await requireUser();
    return Response.json({ preferences: await getNotificationPreferences(user.id) });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") return Response.json({ error: "Invalid settings." }, { status: 400 });
    const patch: Partial<NotificationPreferences> = {};
    for (const key of ["master", "messages", "calls", "chapters", "episodes"] as const) {
      if (typeof body[key] === "boolean") patch[key] = body[key];
    }
    return Response.json({ preferences: await saveNotificationPreferences(user.id, patch) });
  } catch (error) {
    return jsonError(error);
  }
}
