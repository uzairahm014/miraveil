/**
 * Free organic marketing kit. It builds post drafts from the real catalogue.
 * Nothing here posts to an account: the owner copies or downloads the text.
 */

export type KitTitle = { title: string; title_english: string | null; year: number | null };
export type KitManga = { title: string; title_english: string | null };

export type PostIdea = {
  day: number;
  platform: "TikTok" | "YouTube Shorts" | "Instagram Reels" | "Reddit" | "Discord";
  format: string;
  hook: string;
  caption: string;
  hashtags: string;
  action: string;
};

const BASE = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://miraveil.vercel.app").replace(/\/+$/, "");

function pick<T>(items: T[], index: number): T | undefined {
  if (!items.length) return undefined;
  return items[index % items.length];
}

export function buildPostIdeas(anime: KitTitle[], manga: KitManga[]): PostIdea[] {
  const ideas: PostIdea[] = [];
  const name = (item?: KitTitle | KitManga) =>
    item ? item.title_english || item.title : "a title from the catalogue";

  const a0 = pick(anime, 0);
  const a1 = pick(anime, 1);
  const a2 = pick(anime, 2);
  const m0 = pick(manga, 0);

  ideas.push({
    day: 1,
    platform: "TikTok",
    format: "15-second title card with the cover art and a slow zoom",
    hook: `POV: you found ${name(a0)} on a quiet night site.`,
    caption: `${name(a0)}${a0?.year ? ` (${a0.year})` : ""} is on the Miraveil catalogue. Open the title page, read the synopsis and save it to your list.`,
    hashtags: "#anime #animetok #miraveil #animeedit #watchlist",
    action: `Link: ${BASE}/anime`,
  });

  ideas.push({
    day: 2,
    platform: "YouTube Shorts",
    format: "Screen recording: search, filter and save a title in under 20 seconds",
    hook: "Three clicks from searching to your watchlist.",
    caption: "A quick look at search, filters and the watchlist on Miraveil. No pop-ups, no fake buttons.",
    hashtags: "#anime #shorts #miraveil #animecommunity",
    action: `Link: ${BASE}/anime`,
  });

  ideas.push({
    day: 3,
    platform: "Instagram Reels",
    format: "Before and after: plain clip, then one editor preset",
    hook: "Same clip. One preset. A very different mood.",
    caption: "The Miraveil editor has a timeline, keyframes and effects. This is a short demo, not a rendered film. Make your own and export it.",
    hashtags: "#animeedit #amv #videoediting #miraveil #reels",
    action: `Link: ${BASE}/editor`,
  });

  ideas.push({
    day: 4,
    platform: "Reddit",
    format: "Text post with one honest build note and a question",
    hook: "I am building a free anime and manga site. What would make you stay?",
    caption: `Miraveil has anime and manga pages, a watchlist, an editor and a companion room. It is free. I want real feedback, not praise. What is missing for you? ${name(a1)} is the title I am testing with right now.`,
    hashtags: "",
    action: `Link: ${BASE}/community/feedback`,
  });

  ideas.push({
    day: 5,
    platform: "TikTok",
    format: "Manga panel scroll, right to left, with a page-turn sound",
    hook: `Reading ${name(m0)} late at night hits differently.`,
    caption: `The manga reader has vertical and page modes, right-to-left reading and saved progress. ${name(m0)} is in the catalogue.`,
    hashtags: "#manga #mangatok #miraveil #mangareader",
    action: `Link: ${BASE}/manga`,
  });

  ideas.push({
    day: 6,
    platform: "Discord",
    format: "Community question with a poll",
    hook: "Pick tonight's watch: comfort show or something new?",
    caption: `Drop your pick. Add it to your watchlist so you do not lose it. Tonight I am looking at ${name(a2)}.`,
    hashtags: "",
    action: `Link: ${BASE}/community`,
  });

  ideas.push({
    day: 7,
    platform: "YouTube Shorts",
    format: "Share-card reveal: paste a title link into a chat",
    hook: "Send one link. It shows the cover, title and synopsis.",
    caption: "Every title page has its own preview card. Share it in a group chat and it still looks right.",
    hashtags: "#anime #shorts #miraveil #share",
    action: `Link: ${BASE}/anime`,
  });

  return ideas;
}

export function buildMarketingKit(anime: KitTitle[], manga: KitManga[]): string {
  const ideas = buildPostIdeas(anime, manga);
  const lines: string[] = [
    "MIRAVEIL — FREE ORGANIC MARKETING KIT",
    `Generated ${new Date().toISOString().slice(0, 10)}. Nothing in this file was posted automatically.`,
    "",
    "HOW TO USE",
    "1. Pick one idea a day. Record it on your phone or with a free screen recorder.",
    "2. Change the wording so it sounds like you. Do not claim streams or features that are not live.",
    "3. Post manually. Reply to real comments. Do not use bots, bought followers or fake reviews.",
    "4. Put your link in the first comment on TikTok and Reels. Keep the caption clean.",
    "",
    "CHANNEL PLAN",
    "- TikTok: 1 short a day, 15–25 seconds. Hook in the first 2 seconds.",
    "- YouTube Shorts: reuse the same vertical clip with a clear title.",
    "- Instagram Reels: reuse the clip, add a simple caption and 3–5 hashtags.",
    "- Reddit: one honest text post a week in a relevant community. Read the rules first. No link spam.",
    "- Discord: a daily question or poll. Pin the invite and the feedback form.",
    "",
    "SEVEN DAYS OF POSTS",
  ];

  for (const idea of ideas) {
    lines.push(
      "",
      `DAY ${idea.day} — ${idea.platform}`,
      `Format: ${idea.format}`,
      `Hook: ${idea.hook}`,
      `Caption: ${idea.caption}`,
      idea.hashtags ? `Hashtags: ${idea.hashtags}` : "Hashtags: none for this channel",
      idea.action,
    );
  }

  lines.push(
    "",
    "LAUNCH ANNOUNCEMENT (post once, then pin it)",
    "Miraveil is open. Anime and manga pages, a watchlist, an editor with a real timeline, wallpapers, community posts and a 3D companion room. It is free while the site grows.",
    `Start here: ${BASE}`,
    "",
    "SEARCH ENGINE CHECKLIST (free, needs the owner's account)",
    `- Sitemap: ${BASE}/sitemap.xml`,
    `- Robots: ${BASE}/robots.txt`,
    "- Add the site to Google Search Console and Bing Webmaster Tools.",
    "- Submit the sitemap in both tools and request indexing for the home page and top title pages.",
    "- Impressions and queries only appear after those accounts are connected. This kit cannot read them.",
    "",
    "RULES",
    "- No paid ads, no bought engagement, no fake accounts, no fake reviews.",
    "- No auto-posting. You press publish.",
    "- Only describe features you can show on screen that day.",
  );

  return lines.join("\n");
}
