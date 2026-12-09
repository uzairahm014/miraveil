import { jsonError, trendingTags } from "@/lib/community";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json({ tags: await trendingTags(10) });
  } catch (error) {
    return jsonError(error);
  }
}
