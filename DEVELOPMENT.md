# Development

## Commands

```bash
npm run dev            # Next dev server on 127.0.0.1:4310
npm run typecheck      # tsc --noEmit
npm run build          # production build
npm start              # production server
npm run db:seed        # apply schema + load db/catalogue.json into Postgres
npm run db:migrate     # schema only
npm run db:export      # refresh the committed catalogue snapshot
npm run clean:tests    # remove tester/verify/persist/switch/stress accounts
npm run test:launch -- --allow-production  # 16-check 800k switch test (temp rows)
npm run validate:media # sample-link script if present
npm run music          # regenerate original tracks (needs ffmpeg)
node scripts/make-clips.mjs
node scripts/smoke.mjs # expects a running server
```

## Conventions

- Server components await Postgres with `all/get/run/transaction` from `@/lib/db`. Never construct SQL with raw user text; use `$1`/`?` placeholders through the helpers. PostgreSQL does not accept a SELECT alias inside an ORDER BY expression.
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

Add tables to `db/schema.pg.sql` with `IF NOT EXISTS`. Existing databases apply the schema on connection through `ensureReady`; `npm run db:migrate` applies it explicitly. Keep `db/catalogue.json` in sync with `npm run db:export` after catalogue changes. Never test destructive statements against production data; use a separate database or a temporary test account.

`db/schema.sql` is the legacy SQLite mirror and is only used by the catalogue export path. New work belongs in `db/schema.pg.sql`.

The old catalogue-refresh commands (`npm run seed`, `npm run import:wallpapers`, `node scripts/import-originals.mjs`) still write the legacy SQLite mirror. The supported seed for the app is `db/catalogue.json` through `npm run db:seed`; keep the JSON current with `npm run db:export`.

## Adding a page

1. Create `src/app/<route>/page.tsx`.
2. Add it to `NAV_GROUPS` in `src/lib/brand.ts` only if it is a top-level destination.
3. Add a loading state if it fetches slowly.
4. Add the route to `scripts/smoke.mjs`.
5. Run typecheck, build and smoke.

## Upload limits

40 MB per file. Allowed: JPEG, PNG, WebP, MP4, WebM, MOV. Post and message attachments use the community module's own validation.
