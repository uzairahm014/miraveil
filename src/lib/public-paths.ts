/** Public marketing and browse pages. Other public routes are listed below. */
export type PublicPage = {
  path: string;
  priority: number;
  changeFrequency: "daily" | "weekly" | "monthly";
};

export const PUBLIC_PAGES: PublicPage[] = [
  { path: "/", priority: 1, changeFrequency: "daily" },
  { path: "/anime", priority: 0.9, changeFrequency: "weekly" },
  { path: "/manga", priority: 0.9, changeFrequency: "weekly" },
  { path: "/wallpapers", priority: 0.8, changeFrequency: "weekly" },
  { path: "/games", priority: 0.8, changeFrequency: "weekly" },
  { path: "/games/nightfall", priority: 0.7, changeFrequency: "monthly" },
  { path: "/community", priority: 0.7, changeFrequency: "daily" },
  { path: "/about", priority: 0.5, changeFrequency: "monthly" },
  { path: "/terms", priority: 0.3, changeFrequency: "monthly" },
  { path: "/privacy", priority: 0.3, changeFrequency: "monthly" },
  { path: "/download", priority: 0.7, changeFrequency: "weekly" },
  { path: "/updates", priority: 0.5, changeFrequency: "daily" },
  { path: "/intel", priority: 0.8, changeFrequency: "weekly" },
  { path: "/detective", priority: 0.8, changeFrequency: "weekly" },
  { path: "/worlds", priority: 0.8, changeFrequency: "weekly" },
];

/** Public metadata and official-link viewing routes do not require accounts. */
export const PUBLIC_TITLE_PATTERNS = [/^\/anime\/\d+$/, /^\/anime\/\d+\/watch$/, /^\/manga\/\d+$/, /^\/intel$/, /^\/detective$/];

/** Guest editor projects live in this browser's IndexedDB/local storage. */
const PUBLIC_EDITOR_PATTERNS = [/^\/editor$/, /^\/editor\/local-[a-z0-9-]{8,40}$/i];

export function isPublicPage(pathname: string): boolean {
  const clean = pathname.replace(/\/$/, "") || "/";
  return (
    PUBLIC_PAGES.some((page) => page.path === clean) ||
    PUBLIC_TITLE_PATTERNS.some((pattern) => pattern.test(clean)) ||
    PUBLIC_EDITOR_PATTERNS.some((pattern) => pattern.test(clean))
  );
}
