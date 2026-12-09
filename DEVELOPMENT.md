# Development

## Commands

```bash
npm run dev            # Next dev server on 127.0.0.1:4310
npm run typecheck      # tsc --noEmit
npm run build          # production build
npm start              # production server
npm run seed           # AniList catalogue
npm run import:wallpapers
npm run validate:media # sample-link script if present
npm run music          # regenerate original tracks (needs ffmpeg)
node scripts/make-clips.mjs
node scripts/smoke.mjs # expects a running server
```

## Conventions

- Server components read SQLite with `all/get/run` from `@/lib/db`. Never construct SQL with raw user text; use placeholders.
- Route handlers that read cookies or the database export `dynamic = "force-dynamic"`.
- Client components use the design classes in `globals.css` (`panel`, `glass`, `btn`, `chip`, `poster`, `display`, `serif`).
- Images are plain `<img loading="lazy">` for remote art. Next image hosts are limited.
- Uploads: validate MIME and size, rename, store under `public/uploads/<area>`.
- Never label SUB as DUB. Never embed a stream you do not have rights to.
- All new features must be recorded in `docs/FEATURE_TRACKER.md` with an honest status.

## TypeScript

`strict` is on. Next 16 page props are Promises:

```ts
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
}
```

## Database changes

Add tables to `db/schema.sql` with `IF NOT EXISTS`, or add them in a migration module. Existing databases apply the schema on connection. Back up `data/afterhour.db` before destructive changes.

## Adding a page

1. Create `src/app/<route>/page.tsx`.
2. Add it to `NAV_GROUPS` in `src/lib/brand.ts` only if it is a top-level destination.
3. Add a loading state if it fetches slowly.
4. Add the route to `scripts/smoke.mjs`.
5. Run typecheck, build and smoke.

## Upload limits

40 MB per file. Allowed: JPEG, PNG, WebP, MP4, WebM, MOV. Post and message attachments use the community module's own validation.
