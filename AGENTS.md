# Personal Website - Agent Instructions

Jeremy Moon's portfolio site (jeremymoon.dev).
It is a Next.js App Router app deployed on Vercel from `main`.

## Commands

```bash
npm run dev      # Dev server on http://localhost:3000 (Turbopack)
npm run build    # npm run check, then the production build (also type checks)
npm run start    # Serve the production build
npm run lint     # ESLint flat config (eslint-config-next core-web-vitals + typescript)
npm run check    # Validate data/content.ts against the content schema
npm test         # Content store tests (node --test, against an in-process PGlite server)
npm run db:dev   # Local content database: PGlite over the Postgres wire protocol on 127.0.0.1:54320, data in .pglite/
npm run db:setup # Create the content table in the database at DATABASE_URL (idempotent)
npm run db:seed  # Store data/content.ts as the first revision of an empty content database
```

The scripts under `scripts/` and `test/` are TypeScript run by Node directly (type stripping), so they import with `.ts` extensions and no `@/` aliases, and the code they load must use only erasable syntax (`erasableSyntaxOnly` in `tsconfig.json`).
Verify changes with `npm run build`, `npm run lint`, `npm test`, and a real browser pass over `/`, `/about`, `/projects` and `/experience` at desktop and phone widths.
Lint is expected to stay at zero findings.

## Stack

- Next.js 16 (App Router, Turbopack), React 19.2, TypeScript 6.0.
- Plain CSS in one stylesheet, `app/globals.css`.
  There is no Tailwind and no CSS-in-JS.
- `three` for the 3D scene, used directly (no React renderer).
- `zod` (v4) for the content schema, `pg` (node-postgres) for the content database.
- `@vercel/analytics` (imported from `@vercel/analytics/next`).

### Version holds

- TypeScript stays on 6.0: `eslint-config-next` and `typescript-eslint` require `<6.1`.
- ESLint stays on 9: `eslint-plugin-react`, `eslint-plugin-import` and `eslint-plugin-jsx-a11y` (bundled by `eslint-config-next`) do not support ESLint 10 yet.
- Node.js is pinned to 26.x through `engines.node` in `package.json`, which Vercel uses ahead of the dashboard setting.
  Keep `@types/node` on the same major, and move both together.
- React is still pinned to `~19.2` in `package.json`.
  The reason for that pin (`@react-three/fiber`) is gone, so lift it with the next dependency update.

## Architecture

The site is four pages over one continuous 3D scene: Home (the Moon), About (the Earth), Projects (Jupiter) and Experience (Neptune).
Moving between pages is a flight through space, so the document must not be replaced on the way.

### One document, four addresses

- `app/(site)/[[...route]]/page.tsx` generates `/`, `/about`, `/projects` and `/experience` at build time, and every one of them renders the same markup: all four pages, each a `<main data-page>`.
  The stylesheet shows the page named by `<html data-route>`.
  Any other address is a 404 (`app/not-found.tsx`), which does not load the scene.
- `app/(site)/layout.tsx` holds what surrounds the pages: the pre-paint script, the canvas container `#stage`, the header, the station rail and the loading readout.
- `lib/prepaint.ts` is an inline script that runs before first paint and sets `data-route`, `data-layout`, `data-intro` or `data-settled` and friends on `<html>` from the address and the screen.
- Links between the pages are plain anchors (`components/site/RouteLink.tsx`), not `next/link`.
  The scene engine catches the click, plays the jump and calls `history.pushState`; a router navigation would skip the jump.
  Before the engine has loaded, the anchor simply loads the page.

### The scene engine

- `lib/descent/engine.js` is plain three.js: the canvas, the camera flight between stations, the jump between pages, scroll, keys and the rail.
  `lib/descent/kit/` holds its parts (Moon, Earth, giant planets, sky, warp streaks, loader, texture formats).
- `components/site/Scene.tsx` loads it once per document with a dynamic import in an effect.
  It is never torn down.
  Without WebGL 2 or AVIF decoding the engine is not loaded and the page is a plain scrolling document (`html[data-noscene]`); if the engine throws while starting, the page reloads once into that same plain document.
- React renders all content.
  The engine reads that markup and sets state on it (panel opacity and `inert`, the current tab), and fills two empty containers itself: `#rail` and `#magStrip`.
  It finds elements by id and class, so keep the ids and classes in `components/site/` in step with the engine and the stylesheet.
- A page is a list of stations: each is a `.snap` section holding one `.panel` (`components/site/Station.tsx`).
  The engine reads how many there are from the markup, but the camera path for each page is written for the current counts (Home 4, About 3, Projects 4, Experience 3).
- Debug parameters: `?still=1` (no animation, for captures), `?station=N` (1-based), `?intro=1`, `?tier=`, `?lite=1|0`, `?fps=1` and `?debug=1` (on-screen readouts).
  `window.__descent` exposes the engine's state.

### Two layouts

- `frame`: a fixed 1440x900 composition, one screen per station with scroll snap.
  `1rem` is 10 design pixels, scaled to the window.
- `flow`: a normal scrolling page for narrow or upright screens and touch tablets, with a window onto the scene above each section.
- The pre-paint script picks one from a media query and keeps `<html data-layout>` current; `components/site/useLayout.ts` reads it in React.
  In the stylesheet the flow rules are written as `html:not([data-layout='frame'])`, so a page without scripts gets them too.

### Server routes

- `/api/now-playing`: behind the About page's music line, cached for 30 seconds.
  It reads the public ListenBrainz feeds for `jere67`, which need no key: the playing-now feed first, then the latest listen as "Last played".
  ListenBrainz imports Spotify plays from every device through its own Spotify connection, managed at listenbrainz.org/settings/music-services/details/ with "Record listening history" on.
  The importer reaches each user only every so often, so live plays rarely show and "Last played" can lag by an hour or more.
  Spotify's own API needs Premium and SoundCloud's needs Artist Pro, which is why the site does not call them.
- `/api/wakatime`: reads the public WakaTime all-time stats for `@jere67`, cached for an hour.
  WakaTime rejects API keys outside editor plugins, so the route uses no credentials and relies on the profile's coding activity staying public.

### Content

All content is one JSON document, in the shape of `lib/content/schema.ts` (zod): `site`, `home`, `facts`, `about`, `projects` and `experience`.
It is stored whole, as revisions, and the pages render only a document that has passed the schema.

- `data/content.ts` is the bundled copy.
  The site shows it only when no database is configured, or when the database is reachable and holds no revision yet.
  It is never a fallback for a failure, because showing it would silently replace what the owner has saved.
  `npm run check` validates it before every build, so a mistake there fails the build, not a page.
  Once a database holds revisions, edits to this file no longer show on a site that uses that database.
- `lib/content/index.ts` (server only) exports `getContent()`, which every page, layout and `generateMetadata` reads; server components pass the parts down as props, and client components import only types from the schema.
  It reads the newest revision uncached, retrying for up to 25 seconds (enough for a suspended Neon compute to wake), and tags the page `content` through a cached constant, so the four pages stay static (●).
  `revalidateContent()` calls `revalidateTag('content', 'max')`: each page is regenerated on its next request, which is itself served the previous page.
  When a database is configured and the read fails, the table is missing, or the newest revision fails the schema, `getContent()` throws with the reason and what to do:
  - during `next build`, the build fails and the host keeps serving the previous deployment;
  - on a running server, the regeneration fails, Next.js keeps serving the page it has, and the first request at least 30 seconds later tries again (Next.js delays retries after a failed regeneration).
  Nothing under `app/(site)` may read cookies, headers or a session, which would make the pages render per request.
- `lib/content/store.ts` keeps the revisions in Postgres (table `content_revisions`, created by `db/schema.sql`).
  Every revision names the one it was based on; that column is unique and only one revision may have none, so history is one line.
  A save based on a revision that is no longer the newest fails with `StaleBaseError`, and restoring saves an old document again as a new revision.
  The store does not validate documents: callers validate before saving and after reading.
  A database without the table raises `MissingTableError`, which points at `npm run db:setup`.
- Images in the document are full site paths (`/space/v1/img/...`) or absolute `https://` URLs, never bare file names, each with the intrinsic size where the markup states one.
- The four project categories are fixed in number (one station each over Jupiter); projects live inside their category, so renaming a category cannot strand a project.
- A skill's icon is either `{ tile }`, its index in the sprite, or `{ src }`, an image drawn in a tile of the same size.
- Nothing the pages render hard-codes the owner's name: page titles come from `titleOf()` in `lib/assets.ts`, and each `<main data-page>` carries its title in `data-title` for the scene engine.
  The exceptions are the signature's drawn strokes (artwork) and the `jere67` account names in the two API routes.

### Code layout

- `data/content.ts`, `lib/content/`, `db/schema.sql`: the content and its layer (see "Content").
- `components/site/`: the pages (`HomePage`, `AboutPage`, `ProjectsPage`, `ExperiencePage`) and their parts.
  Most are server components; the client ones are the project pager and dialog, the roles table, the clock, the two widgets, copy email and `Scene`.
- `lib/assets.ts`: the route list and page titles.
- `scripts/`: the content check and the database scripts; `test/`: the store tests.
- `app/fonts/`: Clash Display, Switzer and B612 Mono, loaded with `next/font/local` in `app/layout.tsx`.
- `public/space/v1/`: textures (`textures/`) and content images (`img/`).

## Assets and the free tier

The site is built to stay inside Vercel's free plan.

- Everything under `public/space/v1/` is served with an immutable one-year cache header (`next.config.js`).
  Never change a file there in place: add it under a new version folder and point the content document (or `lib/descent/kit/formats.js`, for textures) at it.
- Images do not go through `next/image`: they are already sized and encoded (WebP, AVIF), and the optimizer's monthly quota would add nothing.
  Use `components/site/Img.tsx`.
- Home's images below the first screen are deferred (`data-src`), and the engine requests them when they are needed.
- Phones and touch tablets get a smaller texture set (`lite` in `lib/descent/kit/formats.js`): GPU memory, not download size, is what makes a mobile browser drop a page.
- Skill icons are one sprite, `img/tech-sprite.webp` (9 columns, 63 tiles; `SPRITE` in `lib/content/schema.ts`); a skill's `icon.tile` is its tile index.

## Styling

- Design tokens are the custom properties at the top of `app/globals.css`.
- Lengths are in `rem`, in tenths of a design pixel (see "Two layouts").
  Do not use `px` for layout, or the frame stops scaling as one piece.
- Motion respects `prefers-reduced-motion`, and hover styles sit behind `@media (hover: hover)`.

## Conventions

- Keep render pure; the React Compiler rules in `eslint-config-next` enforce it.
  Do not call `Math.random()` during render, define components inside other components, or read `ref.current` in dependency arrays.
- Put content in the content document (schema and `data/content.ts`) rather than hard-coding it in components.
- Prefer native platform features over hand-rolled ones (the project detail is a `<dialog>`), and delete dead code rather than keeping it around.
- Local browser-test scripts live in `.playwright-mcp/`, which is not part of the site; run them headless.

## Environment

- `DATABASE_URL` (optional): a Postgres connection string for the content database.
  Without it (or with it empty) the site renders the bundled content and needs no database at all.
  In production it is Neon's pooled connection string, managed by Neon's Vercel integration with `sslmode=require`.
  The store rewrites `prefer`, `require` and `verify-ca` to `verify-full` (`withVerifiedTls` in `lib/content/store.ts`), so the certificate and host name are always checked and node-postgres does not warn that its next major version will weaken those modes.
  `channel_binding` in the string is ignored by node-postgres, and the store does not turn channel binding on: `verify-full` already rules out the man in the middle it guards against.
  It must be set for builds as well as at runtime, since the pages are rendered at build time.
  With it set, the database must be reachable and set up (`npm run db:setup`) when the site builds, or the build fails rather than publishing the bundled content.
  Locally, run `npm run db:dev` and use `postgresql://postgres:postgres@127.0.0.1:54320/postgres`.
  `npm run db:setup` and `db:seed` read it from the environment or from `.env.local`, like `next dev`.
- Both widgets read public endpoints and need no variables.

When an upstream call fails, the API routes return 500 and log the upstream status and error.
The widgets then fall back to `--` hours and "Nothing right now".

## Shared Memory Workspace

Use `../wiki/index.md` as shared long-term memory when relevant; follow only relevant links and its write workflow for durable facts, decisions, and relationships. This project's files remain authoritative for current project state.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
