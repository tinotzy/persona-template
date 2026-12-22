# PERSONA TEMPLATE

**A CapCut template & Alight Motion preset index — data-first, built by TinoXD.**

Persona Template is a template discovery platform for editors: a real catalog of CapCut
templates and Alight Motion presets with published metadata (ratio, dimensions, duration,
photo slots, creator, song, package variants, related projects), WebP covers and MP4
previews. It is an independent index — it never rehosts templates and never invents
metadata.

- **Live:** <https://persona-template-beta.vercel.app>
- Production stack: Next.js 15 (App Router) · TypeScript · Tailwind CSS · GSAP + ScrollTrigger · Lucide
- Deploy target: Vercel (project `persona-template`, region `sin1`)
- Repository: <https://github.com/tinotzy/persona-template>
- Developer: **TinoXD**

---

## 1. What is implemented

### Discovery
- **Home page**: headline hero with the two entry cards ("Bikin template dari link" / "Pakai
  template yang sudah ada"), a specimen card, curated "Editor's picks", "Fresh in the index",
  per-application collections, how-it-works strip and a data-provenance panel.
- **Catalog** (`/explore`, `/capcut`, `/alight-motion`, `/search`): search by title, creator
  handle, song or template ID; filter by application, aspect ratio, duration bucket and photo
  slot bucket; five sorts; faceted counts; infinite scroll plus an explicit "load more";
  loading skeletons, empty state, error state with retry and a "random pick" action.
  Filter state is mirrored into the URL so any view is shareable.
- **Detail page** (`/t/[id]`): cover ⇄ MP4 preview switch, full spec sheet (ID, app, ratio,
  dimensions, duration, slots, tier, package, preview availability), creator credit, song
  credits, package variants, related templates, provenance block, copy-link and open-source
  actions, per-page SEO metadata and `CreativeWork` structured data.
- **Photo workbench** (`#workbench` on every detail page): drop your own photos into the
  record's published slots, replace or clear individual frames, switch Fill/Fit cropping, frame
  each slot individually (zoom 1–2.5×, pan X/Y — clamped to the photo's own overflow so the
  background can never show through), scrub the timeline with the pointer or arrow keys, pick
  one of four presets from our own render engine, set the pacing of each slot so the rhythm can
  match the template's own preview, choose export quality (720p / 1080p / source resolution) and
  frame rate (30 / 60 fps), then record to a video file (`video/mp4` where the
  browser supports it, otherwise WebM) and save it. Recording happens on an off-screen canvas at
  the chosen resolution, so the exported file is not limited to the preview's on-screen size.
  Everything runs on the visitor's device — no upload, no server, object URLs revoked on
  unmount. The panel states plainly that the motion comes from our preset library, not from the
  CapCut/Alight Motion project.

### Render engine (v1)
`lib/render/engine.ts` is a self-contained template runtime rather than a single hard-coded
effect:

- **Preset language** — `slab-cut`, `whip-reel`, `flash-sheet`, `wipe-strip`, each with its own
  transition cycle (`cut`, `punch`, `whip`, `slide`, `flash`, `wipe`, `crossfade`), motion
  (`push-in`, `kenburns`, `drift`), easing curve, chrome (progress slab, coloured frame, index
  chip) and accent colour.
- **Deterministic timeline** — `planOf()` tiles the record's published runtime into slots and
  attaches a transition to each boundary (share of the slot, hard cap, easing).
  `presetFor(id, slots)` picks the default preset from the record id, so a record always
  renders the same way and short templates get the snappier presets.
- **Timing from our own scrape** — `lib/data/editor-proofs.ts` reads the `replaceableSlots[]`
  ranges the scraper already recorded in `data/source/editor.json` and turns them into a per-slot
  schedule, and the same reader serves the proofs an operator uploads through `/admin` (a payload
  with an `editor` / `editorProofs` block makes the pacing live without a deploy; imported proofs
  win over bundled ones, and neither can shadow the other with a stale row). No request, works in every data mode, and it is the template's own rhythm rather than
  an even split. It is bound by the same falsification rules as the page reader below (slot count
  must equal the catalog row, boundaries inside the runtime, no overlap, duplicates collapsed), so
  a stale or half-written proof falls back to even tiling instead of a wrong schedule.
- **Pacing from the source** — `lib/data/source-timing.ts` reads a template page once (data
  cache, daily) and looks for an embedded structure block (`timeline` / `slots` / `layers` /
  `tracks`) with timed media elements. It only returns a schedule when the evidence matches the
  catalog row — same slot count, boundaries inside the published runtime, non-overlapping media
  elements, duplicates collapsed — and `null` for a silent, broken or contradicting page. The
  workbench asks `GET /api/timing/[id]` on mount — the scrape proof is tried first, the page
  second — adopts the schedule when it arrives, and prints which of the three happened ("datang
  dari hasil scrape struktur project template ini", "dibaca dari struktur halaman sumbernya", or
  "nggak menerbitkan timing per slot"). A schedule the visitor typed is never overwritten.
- **Indonesian copy, guarded** — everything a visitor or a screen reader hears is Indonesian,
  including the quiet strings a screenshot never shows (`aria-label`, `eyebrow`, `placeholder`, and
  the `label:` fields of spec/fact lists). `npm run check:copy` scans `app/` and `components/` for
  those four shapes and fails on a small deny-list of English UI words; brand names, ratios and
  loanwords ("Export", "Reset", "Preview MP4", "Template ID") are deliberately allowed.
- **Export budget before recording** — `lib/editor/export-budget.ts` turns the output size and
  frame rate into the same bitrate the recorder asks for (`width × height × fps × 0.09`), so the
  workbench prints "≈ 29 MB · 5.6 Mbps · 1080×1920" *before* the visitor commits, and warns when an
  export is heavy for a phone (`HEAVY_EXPORT_BYTES`). The estimate and `MediaRecorder` read one
  function, so the number shown is the number requested — never a guess dressed as a promise.
- **Settings that travel in the link** — `lib/editor/share-state.ts` encodes the typed pacing,
  preset, fill/fit, resolution, fps and per-slot framing into the URL hash
  (`#v1;p=3.2,3.4;e=whip-reel;…`), so a reload or a pasted link restores the recipe. Photos never
  travel — they are local blobs, never uploaded. The format is readable text that degrades field by
  field: an unknown version restores nothing, a bad clock or framing is dropped, and only values
  that differ from the defaults are written. Framing is what gets sacrificed when a link would stop
  being pasteable (`MAX_HASH_LENGTH`). A schedule that arrived in the link counts as the visitor's
  own, so the source lookup never replaces it.
- **Usable on a phone** — the slot strip is four columns below `sm` and, past twelve slots, a
  bounded scroll area (`max-h-[19rem]`, `overscroll-contain`) with a "geser daftar" hint, so a
  27-slot template no longer pushes the export controls a screenful down; the two tile buttons grow
  to 28 px on touch sizes, and the pacing inputs drop to three columns under 380 px.
- **Undo and redo for slot edits** — removing a photo or clearing all of them used to be final: the
  object URL was revoked on the spot, so the visitor had to pick 15–27 files again. The workbench now
  keeps a bounded history (8 steps) of the slot area and prints "Semua foto dihapus · 2 langkah bisa
  dibatalkan · 1 bisa diulang" with **Urungkan** / **Ulangi**, ⌘Z / Ctrl+Z and ⇧⌘Z / Ctrl+Shift+Z
  (Ctrl+Y too). A blob is freed only when no snapshot and no visible slot refers to it
  (`lib/editor/slot-history.ts`), and a new edit drops the redo branch. Typing in a field never
  triggers the shortcuts.
- **Export queue** — filling record #267, recording it, then filling #38 and recording that meant
  doing it all twice by hand. **Tambah ke antrean** in the export panel now copies the slots, the
  preset, the pacing, the framing and the output pixels into IndexedDB
  (`lib/editor/export-queue.ts`, ≤ 8 clips), and `/antrean` records the list front to back:
  `lib/editor/record-job.ts` drives the same `frameAt` + `paintScene` against an off-screen canvas
  because a queued job carries everything the workbench's `stateRef` would have held, then downloads
  each clip and drops it from the queue. Nothing is uploaded, the queue is per browser, and a
  blocked run says so instead of pretending.
- **Keyboard-walkable slots** — the slot strip is a roving-tabindex grid: one tile is
  tabbable, arrows move by a cell (three columns), Home/End jump to the ends, and walking
  parks the playhead so the framing panel follows the tile you land on. Focus rings sit
  inside the tile (`outline-offset: -3px`) because the tile is clipped by `overflow-hidden`.
- **Detail reads that keep paying off** — `lib/data/detail-cache.ts` remembers the detail
  payloads a render managed to read (30 min TTL, 600 entries, oldest-first eviction). Because a
  remembered row is already merged, `needsDetail()` skips it and the next render spends its limited
  reads on records that still have none — so creator, song credit and relations spread through the
  catalog instead of resetting to the same first screenful after every rebuild. Honest limits: this
  lives in one server instance's memory, so a cold start begins at the top again, and nothing is
  persisted — a frozen copy of upstream would be a lie once the source changes.
- **Pacing per slot** — passing `slotDurations` to `planOf()` (and to `frameAt()` via
  `FrameEnv`) replaces even tiling with an explicit schedule: the workbench exposes one number
  input per slot so the rhythm can be matched against the template's own preview, and the
  exported clip length becomes the sum. Values are clamped per slot (0.2–30 s), a schedule over
  60 s is scaled down as a whole so the proportions survive, and anything unusable (empty list,
  `NaN`, non-positive entry, more slots than the engine draws) falls back to even tiling instead
  of rendering a broken plan. Transitions scale with the slot they enter, so a 0.5 s slot gets a
  0.15 s blend rather than the preset's full-length one.
- **Pure scene graph** — `frameAt(env, t)` turns a timestamp into a list of drawing ops
  (images with cover-fit maths, clip windows, rects, text) without touching the DOM, so the
  schedule can be asserted in plain Node. `lib/render/paint.ts` is the only DOM-aware file and
  just maps ops onto canvas 2D calls.
- **Same code for preview and export** — the live preview and the recorded file both call
  `frameAt` + `paintScene`, so what you watch is what gets encoded, down to the frame.
- **Search palette**: `⌘K` / `Ctrl+K` / `/` opens an API-backed quick search with keyboard
  navigation.
- **Build from a link** (`/from-link`, `GET /api/link?url=…`): paste a CapCut template link, an
  Alight Motion preset link, or a TikTok / YouTube video. The server reads only what the page
  publishes publicly — Open Graph tags, JSON-LD `VideoObject`, or the platform's oEmbed
  endpoint — and returns a draft record (title, cover, preview MP4, dimensions, duration, and
  any template link found in the caption). Fields nobody publishes stay empty: the photo-slot
  count and the runtime are yours to set, and the notes say so. The draft opens straight into
  the same workbench, so a link becomes an exportable clip without touching the catalog.
  The probe is guarded: http(s) only, standard ports, no credentials, and every private /
  loopback / link-local host is refused before any request leaves the server.

### Experience
- Clean product design system, aligned with the template sites visitors already know: Plus
  Jakarta Sans throughout, white surfaces on a light canvas, 1px hairlines, soft layered
  shadows, 12–24px radii, one violet accent (`#6C5CE7`) and quiet tinted chips. The old
  Neo-Brutalist palette names are remapped in `tailwind.config.ts` (`yellow`, `blue`, `coral`,
  `green` now resolve to soft tints), so every existing surface picked up the new look without
  rewriting its markup.
- Indonesian UI throughout the product — storefront (nav, hero, cards, detail, workbench,
  search, errors, `/from-link`, the draft notes a link read produces) **and** the admin desk.
  Only code comments and commit messages stay in English so the internals remain easy to
  maintain. Keeping one language removes the "half-translated" seams: a link draft and the
  admin record it may become now describe slots, ratios and runtimes with the same words.
- Home mirrors the "paste a link / pick a template" flow: headline, two entry cards, a specimen
  card with a play badge, then the catalog grid with `N foto` and runtime pills on each cover.
- GSAP + ScrollTrigger motion: hero entrance, word-mask text reveal, staggered cards,
  scroll reveals, hover lift on cards, skeleton shimmer. All animation is wrapped
  in `gsap.matchMedia("(prefers-reduced-motion: no-preference)")` and additionally disabled in
  CSS, so reduced-motion users get the static layout.
- Responsive from 320px phones to wide desktops: no horizontal overflow, ≥40px touch targets,
  single-column hero, 2-up mobile catalog grid, collapsible filter drawer, full-screen mobile nav.

### Operations
- **Admin desk** (`/admin`) with real authentication, catalog statistics computed from loaded
  records, aspect-ratio distribution, featured/hidden controls, import and reset, cache refresh.
- Public JSON API: `GET /api/templates`, `GET /api/templates/[id]`.
- `sitemap.xml`, `robots.txt`, Open Graph image route, security headers.

---

## 2. Quick start

```bash
npm install
npm run dev          # http://localhost:3000
```

The repository ships with a bundled catalog snapshot in `data/source`, so the site runs with
**zero configuration and zero network access**.

Quality gates used before delivery:

```bash
npm run typecheck    # tsc --noEmit
npm run lint         # next lint
npm run build        # production build
```

---

## 3. Data architecture

The data layer is deliberately separated from the UI:

```
data/
  editorial.json          curated picks + hero specimen (selection only, no metadata)
  source/
    templates.json        verbatim /api/templates records (the catalog)
    details.json          verbatim /api/t/{id} records (creator, songs, related, author)
    meta.json             provenance: upstream, capture time, counts, notes
lib/data/
  types.ts                raw + normalized models
  normalize.ts            defensive normalisation (missing stays missing)
  snapshot.ts             bundled snapshot loader (server-only)
  live.ts                 optional upstream proxy with timeouts + in-memory cache
  overrides.ts            admin persistence (Vercel Blob / local file / read-only)
  dataset.ts              assembly, relations, detail merge, statistics, caching
  query.ts                pure search / filter / facet / sort / pagination engine
  validate.ts             import validation
  pages.ts                server-side page query helper
  source-timing.ts        per-slot schedule read off a source page (strict)
  editor-proofs.ts        per-slot schedule from our own scrape's slot ranges
```

### The normalized model

Raw upstream fields are mapped onto one `Template` type. Unknown, empty or unusable values
become `null` — never a placeholder string, never a guess. The UI renders those explicitly
("Not published", "creator n/a"). Covers and previews resolve to the documented upstream
endpoints (`/api/t/{id}/cover.webp`, `/api/t/{id}/preview.mp4`).

Detail payloads are merged over catalog records field-by-field, and any `related` record that
the catalog has not seen yet is promoted into the index. That is why the bundled 83 captured
records expand to **124 usable records** at runtime without inventing anything.

### Three data modes

| Mode | Selected by | Behaviour |
| --- | --- | --- |
| `snapshot` | default | Reads `data/source`. Fully static-friendly, no network. |
| `live` | `PERSONA_DATA_SOURCE=live` | **Production default.** Proxies the upstream public API at request time. The first page reports `counts.all`, so the remaining pages are fetched in parallel (one round trip instead of eight), details are resolved per template, everything is cached for ~5 minutes per instance and the request times out at 9s. Falls back to the bundled snapshot, with a visible notice, when upstream is unreachable. |
| `store` | admin import | Uses a dataset imported through the admin desk, persisted in the configured store. |

Statistics never mix sources: every count on the site is derived from the records actually
loaded.

### Refreshing the catalog

Two supported paths, both dependency-free:

```bash
# A. direct from the public API
node scripts/fetch-catalog.mjs                        # catalog → data/source
node scripts/fetch-catalog.mjs --details 24           # + 24 detail payloads
node scripts/fetch-catalog.mjs --app capcut --limit 60

# B. from scrape.py output (JSON or CSV)
python3 scrape.py --out output
node scripts/import-scrape.mjs output                 # writes data/source/*

# C. from the Templary v5 scraper (tools/scraper.js)
npm install --no-save --no-package-lock axios cheerio   # scraper-only deps, not app deps
node tools/scraper.js > hasil.json                      # public pages only, no media downloads
node scripts/import-templary.mjs --in hasil.json        # writes data/source/*
```

The import script accepts `templates.json`, `details.json` **or** `templates.csv`
(scrape.py's merged rows are mapped back onto API field names), validates IDs, de-duplicates
and writes provenance into `meta.json`. The admin desk accepts the same JSON through the
browser.

#### Templary scraper (`tools/scraper.js`)

`tools/scraper.js` is a standalone scraper for the public upstream pages: it reads the listing
and detail HTML, takes the embedded JSON, and emits one file. It never downloads covers, preview
MP4s or project files and it never runs a renderer. Its principles match the rest of this
project: a value the page does not publish stays `null` or `[]`, nothing is inferred, and
`editableStatus` is only `editable` when the duration, ratio, a timed timeline and at least one
valid replaceable slot were all actually found. Ctrl+C still writes the partial file.

```bash
node tools/scraper.js --no-details --limit=2      # quick look, list pages only
node tools/scraper.js --platform=capcut           # one platform
node tools/scraper.js --compact                   # drop the detail payloads, keep the index
```

`axios` and `cheerio` are the scraper's own dependencies. Install them with `--no-save` so the
Next.js build stays lean — the app itself never imports the scraper.

This is the only scraper in the repository. The earlier, dependency-free
`scripts/scraper-templateviral.js` was removed in its favour: it only collected the index and
could not tell whether a template was actually editable.

`node scripts/import-templary.mjs` then maps the Templary shape (`platform`, `aspectRatio`,
`duration`, `resolution`, `metadata.photoCount`, `editor.requirements`) onto this site's raw
record shape, validates ratios/durations/slot counts again, and writes four files:

| file | contents |
| --- | --- |
| `data/source/templates.json` | catalog rows in the shape the app already reads |
| `data/source/details.json` | per-id detail rows (creator handle/name, related IDs, page URL) |
| `data/source/meta.json` | provenance: source, capture time, per-app counts |
| `data/source/editor.json` | only what the scrape could prove per project: `editableStatus`, replaceable slot ranges (`startTime`/`endTime` — the pacing source), timeline availability, transition/effect/animation names, and the missing pieces |

#### Getting a scrape into production, with its timing

`npm run import:templary` writes four files; the admin area accepts **one** combined document.
`scripts/build-import-payload.mjs` is that bridge, and it is what carries the per-slot timing:

```bash
node tools/scraper.js --limit=0                 # 1. scrape (axios/cheerio, --no-save)
node scripts/import-templary.mjs --in hasil.json # 2. -> data/source/{templates,details,meta,editor}.json
npm run build:import-payload                    # 3. -> import.json  (--in, --out, --limit, --print)
# 4. Admin -> Impor: paste or load import.json
```

The payload is exactly `{ templates, details, capturedAt, editor }`. The `editor` block is the
scrape's replaceable slot ranges; `/admin` validates it, stores only the ranges it can use, and
`GET /api/timing/[id]` then answers `source: "store"` for those records — no redeploy, and the
workbench adopts the rhythm on the next page load. A JSON snippet showing the shape (the numbers
are illustrative, not any template's published timing):

```json
{ "editor": { "267": { "replaceableSlots": [
  { "index": 0, "startTime": 0, "endTime": 2.4, "duration": 2.4 }
] } } }
```

Verify it landed: `curl -s https://<host>/api/timing/267` → `"source":"store"`, or open the record
and read the pacing note ("Angka ini datang dari hasil scrape yang diunggah lewat admin"). A block
that contradicts the catalog row (wrong slot count, boundaries past the runtime, overlaps) is
rejected at read time and the pacing note stays honest. `npm run check:import` (4 groups) keeps the
sample in `data/samples/import-two-records.json`, the builder and this promise in step: it runs the
sample through the route's own validator, turns a proof into a real schedule, and proves junk costs
the pacing but never the catalog.

A payload whose `schemaVersion` is not `5.0.0` is refused, and `scripts/import-scrape.mjs`
refuses a Templary file outright, so an unnormalised scrape can never slip into the snapshot.
`npm run check:templary` covers the mapping (12 groups); two of them push real `tools/scraper.js`
output through the importer and are skipped automatically when the scraper's dependencies are
not installed.

### Detail warm-up (creator / songs / relations)

The public index publishes the creator handle, song credit and related-template list only on
the per-record detail endpoint — a catalog row carries none of them. Grids therefore enrich
**just the rows they render**: one detail read per row, at most 24 per render, ten in parallel,
2.5s timeout, served from the detail cache (`lib/data/enrich.ts` + `withDetails()` in
`lib/data/dataset.ts`). A failed or slow read leaves the row exactly as the catalog published
it; nothing is filled in from guesswork. Snapshot and admin-import modes never take this path,
so the bundled catalogue gains no field it cannot back up.

`npm run check:enrich` covers the selection rules, the merge (catalog identity and editorial
flags always win), the "no invention" behaviour and the concurrency cap.

### Upstream caching (why the origin is not hammered)

The live catalogue is **ten upstream pages of sixty records**. Pulling all ten on every
instance every five minutes was the most expensive thing this app did, and the data does not
change by the minute. The policy now lives in one file, `lib/data/cache-policy.ts`:

| Layer | Catalogue | Detail payloads | Effect |
| --- | --- | --- | --- |
| Platform data cache (`next.revalidate` + tags) | 24 h | 1 h | Stored responses are served immediately and refreshed **in the background**, so the origin sees roughly one catalogue pull a day per region regardless of instance count. |
| In-process cache | 30 min | 30 min, max 500 entries | While warm, a request touches no network at all. Oldest detail entries are evicted first. |

`isFresh()` fails closed: a missing, future-dated or zero-TTL entry is treated as stale, so a
clock skew between instances can never pin an undatable payload. Data-bearing pages keep
`export const dynamic = "force-dynamic"` — this is a fetch layer, not a page cache.

The admin **Segarkan katalog** button is the only thing that forces an immediate re-pull: it
drops both in-process caches, purges the `upstream-catalog` and `upstream-detail` tags, then
rebuilds. `npm run check:cache` pins the windows, proves `isFresh`/`ageOf` fail closed, and
asserts every catalogue read site actually passes the cached options.

### Honest data notes

- Production runs in `live` mode, so the catalog mirrors the upstream index as it is now:
  **601 records** at the time of writing (CapCut 22, Alight Motion 579). Coverage is therefore
  complete while upstream is reachable; when it is not, the bundled snapshot (83 records from
  2026-12-19) takes over and the provenance panel says so.
- The upstream API publishes **no publish dates and no view counts**. Therefore "newest" and
  "most popular" sorting are intentionally absent, and the home page labels its newest slice
  as a capture window rather than a trend ranking.
- Missing creator/song/dimension data is displayed as missing — the platform never fills gaps.

---

## 4. Environment variables

Copy `.env.example` to `.env.local`. Everything is optional for running the site.

| Variable | Required | Purpose |
| --- | --- | --- |
| `PERSONA_DATA_SOURCE` | no | `snapshot` (default) or `live`. |
| `PERSONA_UPSTREAM` | no | Override the upstream base URL (default `https://templateviral.web.id`). |
| `NEXT_PUBLIC_SITE_URL` | no | Canonical origin for metadata, sitemap and OG images. On Vercel this falls back to `VERCEL_PROJECT_PRODUCTION_URL`. |
| `ADMIN_PASSWORD` | admin | Enables the admin desk. Without it (and a secret) admin stays locked. |
| `ADMIN_SESSION_SECRET` | admin | HMAC key for the session cookie (`openssl rand -hex 32`). |
| `BLOB_READ_WRITE_TOKEN` | no | Enables persistent admin edits/imports on Vercel. |

---

## 5. Admin desk & security

- Authentication is a **signed HttpOnly cookie** (`persona_admin_session`), HMAC-SHA256 over a
  JSON payload with an 8-hour expiry, verified in middleware (Web Crypto, edge-safe) and again
  in server components. Passwords are compared as SHA-256 digests using a timing-safe compare.
- `/admin/login` is the only public admin route; `/admin/*` redirects to it, `/api/admin/*`
  answers `401`. The login endpoint is rate limited per instance (8 attempts / 10 minutes).
- If `ADMIN_PASSWORD` or `ADMIN_SESSION_SECRET` is missing, admin is **disabled** with an
  explicit message — there is no fallback password and no demo backdoor.
- Admin writes go through a store adapter:
  - `blob` — Vercel Blob (`BLOB_READ_WRITE_TOKEN`), the production path.
  - `file` — `./.data/overrides.json`, development only.
  - `readonly` — serverless without Blob: reads still work, writes return `503` with guidance.
- Imported records are validated (shape, IDs, 5,000-record ceiling, prototype-key rejection)
  before they are persisted.
- JSON-LD blocks are escaped, so a hostile title inside an imported dataset cannot break out of
  the script element.

---

## 6. Deploying to Vercel

Current production deployment:

| | |
| --- | --- |
| Project | `persona-template` (`prj_QCmitmOJxAR80epnCSLP6X0iLNgC`) |
| Production URL | <https://persona-template-beta.vercel.app> |
| Region | `sin1` (pinned in `vercel.json`) |
| Environment | `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET` (encrypted), `NEXT_PUBLIC_SITE_URL`, `PERSONA_DATA_SOURCE=live` |

> `persona-template.vercel.app` is owned by an unrelated account, so Vercel assigned the
> `-beta` domain. `NEXT_PUBLIC_SITE_URL` must match the real production domain, otherwise
> canonicals, the sitemap and the OG image URL point at a stranger's site.
>
> Git auto-deploy is disabled on this project: pushing to the branch does **not** ship by
> itself. Create a deployment from the branch (or run `vercel --prod`) after each push.

First-time setup:

1. Import the repository into Vercel (framework auto-detected as Next.js).
2. Leave the data source on `snapshot` for a zero-config deploy, or set
   `PERSONA_DATA_SOURCE=live` to proxy the upstream catalog.
3. Set `ADMIN_PASSWORD` + `ADMIN_SESSION_SECRET` if the admin desk is required.
4. Create a public Vercel Blob store and set `BLOB_READ_WRITE_TOKEN` so admin edits persist
   across deployments.
5. Set `NEXT_PUBLIC_SITE_URL` to the production domain.

Notes for serverless:

- Nothing depends on a persistent local filesystem: media is loaded by the browser directly
  from the upstream endpoints, and dataset state lives in the bundle or in Blob.
- `vercel.json` pins the `sin1` region, which suits the Indonesian audience of the source index.

---

## 7. Project structure

```
app/
  layout.tsx                 fonts, header/footer, metadata
  from-link/                 paste a CapCut/AM/TikTok/YouTube link → draft + workbench
  api/link/                  guarded link probe (OG / JSON-LD / oEmbed → draft)
  page.tsx                   homepage
  explore/ capcut/ alight-motion/ search/   catalog surfaces
  t/[id]/                    template detail (+ loading skeleton)
  admin/login, admin/(desk)/ overview, templates, import
  api/templates(.id)         public JSON API
  api/timing/[id]            per-slot timing from the scrape proof or the source page
  api/admin/*                login, logout, overrides, import, reset, refresh
  sitemap.ts robots.ts opengraph-image.tsx icon.svg error.tsx not-found.tsx
components/
  site/                      header (mobile nav, ⌘K), footer, logo
  search/                    command palette
  templates/                 cards, cover with fallback, media switch, catalog browser
  home/                      hero, ticker, app panels, how-it-works
  admin/                     login, nav, toggles, import, refresh
  motion/                    GSAP provider + split text
  ui/                        section heading, skeletons, copy link, action link
lib/                         data layer, auth, formatting, branding
lib/render/                  own render engine (engine.ts) + canvas painter (paint.ts)
lib/link/parse.ts            pure link parsing + SSRF guard for "build from a link"
lib/editor/timeline.ts       aspect ratio, canvas size, clip length helpers
lib/editor/share-state.ts    workbench settings encoded into the URL hash
lib/editor/slot-history.ts   bounded undo/redo history and which blob URLs may be freed
lib/editor/export-queue.ts   queue jobs, their totals/labels, and the IndexedDB store
lib/editor/record-job.ts     records a queued job off-screen, then hands it to the download flow
lib/editor/export-budget.ts   bitrate, size estimate and the line shown before recording
lib/cover-poster.ts          deterministic fallback cover posters
data/                        bundled snapshot + editorial selection
scripts/                     fetch-catalog.mjs, import-scrape.mjs, import-templary.mjs,
                             build-import-payload.mjs (snapshot -> one admin import payload),
                             check-timeline.mjs, check-poster.mjs, check-render.mjs,
                             check-link.mjs, check-share.mjs, check-templary.mjs
tools/scraper.js             standalone Templary v5 scraper (public pages, JSON out)
```

---

## 8. Verified behaviour

Executed in this workspace:

- `npm install`, `npm run typecheck`, `npm run lint`, `npm run build` — all clean.
- `npm run check:enrich` (13 groups — which rows get a detail read, merge priority, failed
  reads leaving rows untouched, relation fallback, order-preserving concurrency cap).
- `npm run check:timing` (11 groups — embedded JSON in `__NEXT_DATA__` / `application/json` /
  flight chunks, media-only collection with the key it lived under, count/runtime/overlap
  agreement, duplicate collapse and preserved gaps, silence/broken/hostile pages returning `null`,
  a scrape proof becoming a sorted de-duplicated schedule, a proof contradicting the catalog row
  being rejected rather than rounded off, proof lookup by numeric or string id, an imported proof
  winning over a bundled one while a stale import never shadows a valid one, an imported block
  being sanitised before storage, and the import round trip keeping only the ranges it can use). The script
  registers `scripts/alias-hook.mjs`, which teaches plain Node the app's `@/…` alias.
- `npm run check:import` (4 groups — the shipped sample validating through the route's own
  validator, a payload built from the real snapshot validating and reporting what it carries, an
  imported proof becoming a real per-slot schedule, and junk in the `editor` block costing the
  pacing but never the catalog).
- `npm run check:copy` (3 groups — the detector catching the English that used to leak into
  `aria-label` / `eyebrow` / `placeholder` / `label:` strings with correct line numbers, brand names
  and Indonesian loanwords being left alone, and every screen-reader and spec label in `app/` and
  `components/` being free of English UI words).
- `npm run check:share` (4 groups — round trip and stable re-encoding, defaults staying out of
  the URL, broken/future/hostile hashes restoring nothing half-finished, and a 27-slot schedule
  surviving while absurd lengths are refused and long links stay pasteable).
- `npm run check:cache` (7 groups — daily catalogue / hourly detail revalidate windows, bounded
  in-process TTLs, fail-closed freshness and age, every catalogue read site using the cached
  options, admin refresh purging all three tags, data pages staying dynamic).
- `npm run check:templary` (12 groups — Templary → site mapping, invalid ratios/durations/slot
  counts rejected, missing fields staying `null`, creator handle vs. bare name, related-ID
  de-duplication, editor-structure proofs, schema guard, plus a scraper → importer round trip
  that only runs when `axios`/`cheerio` are installed).
- Pure-logic test suites: `npm run check:timeline` (10 groups, including the 720p/1080p/source
  size maths), `npm run check:poster` (8 groups),
  `npm run check:queue` (7 groups — what counts as a recordable job, the clamps on slot
  count/length/fps/quality/output pixels, pacing carried with the job or dropped, the totals, the
  row and header labels, and a progress line that never points outside the queue), `npm run check:link` (10 groups — SSRF guard,
  source detection, meta/entity parsing, ISO durations, ratio mapping, CapCut and Alight
  drafts, oEmbed drafts with caption template links, title de-branding + app inference,
  metadata-free pages),
  `npm run check:render` (22 groups — schedule
  tiling, easing, preset determinism, frame stability, op bounds and canvas coverage, each
  transition kind, empty slots, clamping, edge-case records, chrome/seed variation,
  per-slot framing staying covered at any zoom/pan, custom pacing following its seconds exactly,
  pacing input clamping/scaling/validation, frames honouring the custom schedule, the shared
  30-slot ceiling keeping every slot of a 15- or 27-slot template reachable, and the export budget
  matching the recorder's bitrate while the size figure reads like a size, an undo never freeing a
  URL that is back on screen, the bounded undo/redo history with its ends, and a restored slot
  counting as in use so an undo never frees the blob it is handing back).
- Routes render `200`: `/`, `/explore`, `/capcut`, `/alight-motion`, `/search?q=…`, `/antrean`,
  `/t/166`, `/t/1517` (relation-only record), `/sitemap.xml`, `/robots.txt`, `/opengraph-image`.
- Snapshot mode: `/api/templates` returns 83 records with facets; `?q=jj` → 14 matches;
  `?app=capcut&duration=15-30` → 13; unknown ID → `404`.
- Live mode on the deployment: `/api/templates?limit=1` reports `total: 601`, `meta.source: "live"`
  and facets CapCut 21 / Alight Motion 458; `/t/208` resolves the creator handle from the live
  detail payload; `/explore?app=capcut` lists 21 records.
- Filtering/sorting/pagination, empty states and the random action are exercised through the API.
- Admin: wrong password → `401`; correct password → signed cookie; `/admin` renders statistics;
  featured toggle persists to `.data/overrides.json` and changes `/api/templates?featured=1`
  from 8 to 7; invalid import → `422`; valid import switches the site to 2 records; reset restores
  the snapshot (83 records / 8 picks); unauthenticated admin API → `401`.
- Unknown template IDs render the custom 404 UI with `noindex` (Next streaming responses keep a
  200 status while still returning the not-found document).

## 9. Limitations, stated plainly

- Covers and MP4 previews are streamed from the upstream index. If the source removes a file,
  the UI shows its fallback tile / "preview did not load" state rather than pretending.
- Popularity, view counts and publish dates do not exist upstream, so they are not displayed or
  sortable.
- The photo workbench renders *your* photos with our own preset library (Persona Render Engine
  v1) at the record's published slot count, ratio and runtime, and records that canvas. It does
  not composite the template's real transitions: those keyframes are never exposed by upstream
  (the public surface carries only cover, preview MP4 and metadata), and they only exist inside
  CapCut / Alight Motion — which is where the "open the real editor on the source" action sends
  you.
- "Build from a link" reads metadata, never project data: CapCut and Alight Motion do not
  publish keyframes through their share pages, so a link gives us a title, a cover, sometimes a
  preview MP4 — not the template's motion. Some hosts answer server-side fetches with 403 or a
  JavaScript shell; the page then says so and asks you to fill the fields by hand.
- Export depends on `MediaRecorder` + `canvas.captureStream`; on browsers without MP4 recording
  the file is WebM. Encoding speed is real time (a 40s clip takes ~40s), because the browser
  records the canvas as it plays rather than encoding an offline frame queue. The `60 fps`
  option only helps when the device can draw the canvas that fast.
- The render engine's presets are ours. They are programmable and tested, but they are not a
  reimplementation of any specific CapCut / Alight Motion template.
- Rate limiting for admin login is per serverless instance, not global.
- In `live` mode the first uncached request per instance waits on upstream (a handful of
  parallel HTTP calls). Content is cached ~5 minutes, so this is a cold-start cost, not a
  steady-state one. Set `PERSONA_DATA_SOURCE=snapshot` for predictable latency.
- The bundled snapshot is frozen at 2026-12-19 (83 raw records → 124 usable) and only matters as
  the fallback path.

---

© 2026 Persona Template — developed by **TinoXD**. Independent project; not affiliated with
CapCut, ByteDance or Alight Motion. Template credit belongs to the original creators.
