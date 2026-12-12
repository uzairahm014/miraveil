/** The public site. Everything not listed here needs an account. */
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
  { path: "/community", priority: 0.7, changeFrequency: "daily" },
  { path: "/about", priority: 0.5, changeFrequency: "monthly" },
  { path: "/terms", priority: 0.3, changeFrequency: "monthly" },
  { path: "/privacy", priority: 0.3, changeFrequency: "monthly" },
  { path: "/download", priority: 0.7, changeFrequency: "weekly" },
];

/** Title pages are public. Watch, read and player routes are not. */
export const PUBLIC_TITLE_PATTERNS = [/^\/anime\/\d+$/, /^\/manga\/\d+$/];

export function isPublicPage(pathname: string): boolean {
  const clean = pathname.replace(/\/$/, "") || "/";
  return (
    PUBLIC_PAGES.some((page) => page.path === clean) ||
    PUBLIC_TITLE_PATTERNS.some((pattern) => pattern.test(clean))
  );
}
