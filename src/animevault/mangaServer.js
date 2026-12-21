const ALLOWED_PATH = /^\/(manga|chapter|at-home\/server)\b/;

export async function mangaDexRequest({ data }) {
  const path = String(data?.path || "");
  if (!ALLOWED_PATH.test(path)) {
    throw new Error("Unsupported MangaDex path.");
  }
  const response = await fetch(`/api/mangadex?path=${encodeURIComponent(path)}`, {
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    let message = `MangaDex returned HTTP ${response.status}.`;
    try {
      const body = await response.json();
      if (body?.error) message = body.error;
    } catch {
      // Keep status error message
    }
    throw new Error(message);
  }
  return response.json();
}
