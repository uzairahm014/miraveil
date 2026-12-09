import { getSessionUser } from "@/lib/auth";
import { jsonError, suggestedCreators } from "@/lib/community";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const viewer = await getSessionUser();
    return Response.json({ creators: await suggestedCreators(viewer?.id ?? "") });
  } catch (error) {
    return jsonError(error);
  }
}
