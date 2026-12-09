# Search and discovery

## Included

- `/sitemap.xml` lists the main pages and every anime/manga detail page in the database.
- `/robots.txt` allows public pages and blocks account, message, library and API paths.
- Open Graph and Twitter metadata with a generated 1200×630 share image at `/opengraph-image`.
- Canonical site URL from `NEXT_PUBLIC_SITE_URL`. Set it to `https://miraveil.vercel.app`.
- Server-rendered pages with real titles, descriptions and catalogue content.

## Google

1. Open [Google Search Console](https://search.google.com/search-console).
2. Add the domain `miraveil.vercel.app` as a URL-prefix property.
3. Verify it with the HTML tag or DNS. This needs access to the domain or Vercel project.
4. Submit `https://miraveil.vercel.app/sitemap.xml`.
5. Use URL Inspection → Request indexing for the home page and key sections.

Google decides what to index. A sitemap does not guarantee ranking. There is no paid advertising campaign in this build, no backlinks and no Search Console verification. Those need the owner's account and a budget.

## Social launch checklist

- Post the live link with the generated share image.
- Publish short clips of the editor, the companion and the Nightfall game.
- Ask early members for feedback, not for fake engagement.
- Keep the public counter honest. Do not buy members or bot traffic.

## Vercel

Set `NEXT_PUBLIC_SITE_URL=https://miraveil.vercel.app` in the project environment so metadata and the sitemap use the production address. The current deployed build uses that address as its fallback.
