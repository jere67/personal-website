# Personal Website - Agent Instructions

Jeremy Moon's portfolio site (https://www.jeremymoon.dev).
It is a Next.js App Router app deployed on Vercel from `main`.

## Commands

```bash
npm run dev      # Dev server on http://localhost:3000 (Turbopack)
npm run build    # npm run check, then the production build (also type checks)
npm run start    # Serve the production build
npm run lint     # ESLint flat config (eslint-config-next core-web-vitals + typescript)
npm run check    # Validate data/content.ts against the content schema
npm test         # node --test: content store (in-process PGlite), sign-in, saving rules, image processing, the editor's pure parts
npm run db:dev   # Local content database: PGlite over the Postgres wire protocol on 127.0.0.1:54320, data in .pglite/
npm run db:setup # Create the content table in the database at DATABASE_URL (idempotent)
npm run db:seed  # Store data/content.ts as the first revision of an empty content database
```

The scripts under `scripts/` and `test/` are TypeScript run by Node directly (type stripping), so they import with `.ts` extensions and no `@/` aliases, and the code they load must use only erasable syntax (`erasableSyntaxOnly` in `tsconfig.json`).
Verify changes with `npm run build`, `npm run lint`, `npm test`, and a real browser pass over `/`, `/about`, `/projects` and `/experience` at desktop and phone widths.
Lint is expected to stay at zero findings.

## Stack

- Next.js 16 (App Router, Turbopack), React 19.2, TypeScript 6.0.
- Plain CSS: the site in one stylesheet, `app/globals.css`; the editor adds `app/edit/(editor)/editor.css`, loaded only under `/edit`.
  There is no Tailwind and no CSS-in-JS.
- `three` for the 3D scene, used directly (no React renderer).
- `zod` (v4) for the content schema, `pg` (node-postgres) for the content database.
- `jose` for the editor's session token, `sharp` for processing uploaded images, `@vercel/blob` for storing them.
  `package.json` overrides the `zod` that `@vercel/blob` pulls in (through `@vercel/oidc` and `@vercel/cli-config`) with the project's own, past an advisory for older 4.x versions.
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
- `app/(site)/layout.tsx` holds what surrounds the pages: the pre-paint script and `components/site/SiteShell.tsx` (the canvas container `#stage`, the header, the station rail and the loading readout).
  The page renders `components/site/SitePages.tsx`.
  The editor's live preview renders the same two components from a draft (see "The live preview").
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
- Preview mode: when `<html data-preview="1">` is set before the engine starts (only `/edit/preview` sets it), the engine takes its page from `data-route` instead of the address, never touches `history` (no `pushState`, no `replaceState`, no `popstate`), moves between pages instantly, skips the intro, and watches each `main[data-page]` to rebuild the carousel strip and the rail when React changes the content.
  The public pages never set it, so none of this runs there.
- `stage.setPaused(on)` (in `lib/descent/kit/core.js`) stops the frame loop on top of the hidden-tab check; the preview uses it while it cannot be seen.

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
- `/api/auth/github` and `/api/auth/github/callback`: signing in to the editor (see "The editor").
- `/api/edit/upload`: image upload for the editor.
- `/uploads/...`: images uploaded in local development, served from `.uploads/`; 404 wherever uploads go to Vercel Blob.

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
  Each page states the revision it was rendered from in `<meta name="content-revision">` (`getContentRevision()`), which is how the editor knows a save is live.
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

### The editor

`/edit` is the owner-only content editor.
It lives outside the `(site)` group: its own layout, no scene, no pre-paint script, rendered per request.
It never reads the content through `getContent()`, so it works when the newest revision cannot be rendered or the database is down.
Triple-clicking the signature on Home opens it with a full page load (`components/site/Signature.tsx`); the public pages know nothing about sessions.

The view (`app/edit/(editor)/`):
- Forms on the left, the live preview on the right; on a phone or a window narrower than 900 px, one at a time with an Edit/Preview switch.
- The forms are organised the way the site is: a tab per page (Site, Home, About, Projects, Experience) and History, and within a page one section per screen (station), in flight order.
- They are drawn from the field map `EDITOR_PAGES` in `lib/editor/spec.ts`, which places every field of the content schema on the screen that shows it.
  `test/editor.test.ts` walks the zod schema and fails if a field has no control, or a control no field.
  A new field in the schema needs an entry there, and a new list item a `create()` with its keys in schema order.
- Controls read and write the document itself by path (`lib/editor/doc.ts`): a change copies only its path and keeps every key in its place, and a control writes only when the owner changes it (`lib/editor/values.ts`).
  So a document loaded and saved untouched is byte for byte the same, which the tests prove for the bundled content and for a document using every nullable and optional variant.
  A nullable text emptied by the owner becomes `null`; a stored empty string stays one.
- Focusing a field moves the preview to the screen that shows it (`screenOf`), and to a project's detail for the fields only the detail shows.
- Problems are checked in the browser with the same `saveIssues` and save rules as the server (`currentSaveRules()` is passed down), shown at a field once the owner leaves it or tries to save, and listed by Save in the owner's words (`lib/editor/messages.ts`, `placeNames`), each a button that opens the field.
  zod is about 32 KB (gzip) of the editor's own JavaScript, which is about 64 KB in all on top of the site's.
- What does not fit on a screen (measured in the preview) is warned about at the screen and by Save; it never blocks saving.
- Images upload in place (choose or drop).
  A file over 4.5 MB is first drawn smaller in the browser, upright by its EXIF orientation, to the size the largest variant of its kind needs (`lib/images/shrink.ts`, from `VARIANTS` in `lib/images/kinds.ts`); HEIC photos are converted when the browser can read them, and SVG logos and icons go as they are.
- Skill icons are chosen from the sprite in a dialog, or uploaded.
- Unsaved work is kept in `localStorage` as the owner types, one draft per version it was started from (`lib/editor/drafts.ts`), and offered back on the next visit; a draft started on an older version says so, since saving it replaces what was saved since.
  Leaving with unsaved changes asks first.
- Saving takes an optional note, then waits for the pages to show the new version; a conflict offers to load the newest version and put the draft back on top, and an ended session keeps the draft and links to signing in again in a new tab.
- History lists every version, shows any of them in the preview (read only), and restores one as a new version after a confirmation.
- When the newest version does not have the shape the forms need (`shapeProblems` in `lib/editor/check.ts`), the editor opens on History to restore an earlier one.
- Version numbers are the database ids, so a refused save can leave a gap.

The live preview (`app/edit/preview/`):
- A frame inside the editor at `/edit/preview`, laid out at 1440 x 900 (or 390 x 844 for the phone view) and scaled down to fit, running the real scene.
  There is only ever one, so one WebGL context.
- It is owner only (it renders a refusal without a session), dynamic, `no-store` and `noindex`, and may be framed only by this origin (`frame-ancestors 'self'`; `/edit` itself has `frame-ancestors 'none'`).
- The editor posts the draft with `postMessage` (at most every 120 ms while the owner types), and where to look; the preview answers what it rendered, where it is, and what does not fit.
  Each side accepts a message only from the other window and only from this origin (`acceptMessage` in `lib/editor/preview.ts`).
  The frame can start before the editor's own page does (Safari often does), so it says `ready` when it starts and again when the editor, once it listens, says `hello`; either order ends with the draft sent.
- It renders `SiteShell` and `SitePages` from the draft, with its own pre-paint script that puts the engine in preview mode, and it moves the engine with `__descent.navigate` and `goStation`, so its address never changes.
  Links inside it do nothing, and a draft that would break the pages (no photo, no role, not four categories, an unknown time zone) is not rendered: the last one that could be stays, with the reason.
- "Without the 3D scene" reloads it as the plain page (`?plain=1`, `html[data-noscene]`); the scene is paused while the preview cannot be seen.
- `measure.ts` finds what runs off a station's screen (desktop) or past the phone's width, and the single-line texts cut short with an ellipsis.

Signing in (`lib/auth/`):
- Only the site owner can sign in: the GitHub account with numeric id `OWNER_GITHUB_ID` (85379750, login `jere67`) in `lib/auth/config.ts`.
  The id is compared, never the login, which can be renamed and reused.
- GitHub OAuth web flow, written by hand in `lib/auth/github.ts`: PKCE (S256), a random `state`, no scopes; GitHub's token endpoint reports errors as HTTP 200 with an `error` field, which is checked.
  The access token is used once, to read `/user`, and never stored.
- Addresses come from a fixed list, never from the request: on Vercel production (`VERCEL_ENV=production`) `https://www.jeremymoon.dev`, off Vercel `http://localhost:3000`, and on preview deployments sign-in is unavailable.
  The redirect URIs `https://www.jeremymoon.dev/api/auth/github/callback` and `http://localhost:3000/api/auth/github/callback` are registered with the GitHub OAuth app and are a fixed contract.
  So the editor works locally only on port 3000.
- The session is a stateless cookie: a JWT signed with HS256 under `SESSION_SECRET` (`lib/auth/session.ts`), for the owner's id and the origin, valid 8 hours.
  It is httpOnly and SameSite=Lax; on https it is `Secure` and named `__Host-session`, on http://localhost neither (Safari refuses Secure cookies there).
  Rotating `SESSION_SECRET` signs everyone out.
- `requireOwner()` in `lib/auth/index.ts` is the one gate, and every mutation calls it itself: each Server Action in `app/edit/actions.ts` and the upload route.
  It requires the request's `Origin` to equal the fixed origin (a missing one is refused too), and a session that verifies (signature, expiry, origin, owner id).
  Next.js additionally aborts Server Actions whose Origin does not match their Host.
- The editor's responses are `no-store` and `noindex`.

Saving (`lib/content/editor.ts`, `app/edit/actions.ts`):
- A save sends the document as JSON text with its `base` (the revision it was loaded from).
  It is checked against the content schema and the save rules (`lib/content/limits.ts`) together, every problem listed by path, before anything is stored.
  A save whose base is no longer the newest is refused as a conflict and stores nothing.
- The document travels as a Server Action argument, which Next.js caps at 1 MB by default (`serverActions.bodySizeLimit`); it is about 52 KB today.
- The save rules apply only when saving, never when reading, so tightening them cannot make a stored revision unreadable.
  Today there is one: an image must be a site path or a file in the site's Blob store (host `<store id>.public.blob.vercel-storage.com`, from `BLOB_STORE_ID` or else the store id in `BLOB_READ_WRITE_TOKEN`).
  `/uploads/...` is allowed only where local uploads are stored and only when `DATABASE_URL` points at this machine (`localhost`, `127.0.0.1` or `::1`), so a local run pointed at a remote database cannot save paths that exist on one laptop.
  They hold no capacity limits (how many roles fit, how long a text may be): the editor measures what does not fit in the preview and warns instead.
- Restoring saves an old revision again as a new one; it checks the schema only, not the save rules.
- After a save or a restore, the editor makes a second call, `awaitPublished`, that requests the four pages at the fixed origin until each states the new revision (up to 30 seconds).
  It has to be a separate call: Next.js applies `revalidateTag` only after the Server Action that called it has finished.
  The pages are only ever regenerated in the background (stale-while-revalidate), so a visitor never gets an error page: if the database cannot be read, the regeneration fails, the previous page stays, and the editor says the revision is saved but not showing yet.
  (`updateTag`, which expires the pages instead, would hand the first visitor after a failed regeneration an error page.)
  This is proven on `next start`; on Vercel the same requests go through Vercel's cache.

Uploads (`lib/images/`, `app/api/edit/upload/route.ts`):
- POST the file's bytes with `?kind=project|photo|work|portrait|logo|music|skill`; the answer is the value that kind's field in the content takes.
  Bodies over 4.5 MB (Vercel's limit for function requests) are refused, counted as they arrive.
- Every upload is decoded by `sharp`, turned upright by its EXIF orientation, resized (never enlarged) to the sizes of the existing files under `public/space/v1/img/`, and encoded afresh as WebP with no metadata (EXIF, GPS, XMP, ICC are all dropped).
  `VARIANTS` in `lib/images/kinds.ts` lists each size and quality and where it comes from.
- SVG is never stored or served as SVG: logos and skill icons are rasterized, other kinds refuse it.
- Files are named by the SHA-256 of their bytes under `img/<kind>/`, cached for a year, and never overwritten.
  They go to Vercel Blob when `BLOB_READ_WRITE_TOKEN` is set, and otherwise, off Vercel, to `.uploads/` (ignored by git), served at `/uploads/...`.
  Local uploads exist only on the machine they were made on, so do not save them into a database the deployed site reads.

### Code layout

- `data/content.ts`, `lib/content/`, `db/schema.sql`: the content and its layer (see "Content").
- `app/edit/`, `lib/editor/`, `lib/auth/`, `lib/images/`, `app/api/auth/`, `app/api/edit/`, `app/uploads/`: the editor (see "The editor").
  `app/edit/(editor)/` is the editor's page and its client components, `app/edit/preview/` the live preview, and `app/edit/actions.ts` the Server Actions both use.
- `components/site/`: the pages (`HomePage`, `AboutPage`, `ProjectsPage`, `ExperiencePage`) and their parts.
  Most are server components; the client ones are the project pager and dialog, the roles table, the clock, the two widgets, copy email, the signature (its triple click opens the editor) and `Scene`.
- `lib/assets.ts`: the route list and page titles.
- `scripts/`: the content check and the database scripts; `test/`: the `node --test` suites.
  `lib/auth/{config,session,github}.ts`, `lib/content/{store,limits,publish}.ts`, `lib/images/{process,storage,kinds,shrink}.ts` and `lib/editor/*.ts` are plain modules (relative `.ts` imports, no `server-only`, dependencies such as `fetch` passed in) so the tests can load them; only server code may import them.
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
  The editor is the exception: it is a working tool, not the composition, and its stylesheet uses real `px`, the site's tokens and typefaces, and everything scoped under `.ed`.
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
- `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`: the GitHub OAuth app, for signing in to the editor.
  Needed at runtime in Production and locally; preview deployments cannot sign in whatever is set.
- `SESSION_SECRET`: the key that signs editor sessions, base64 of at least 32 random bytes (`openssl rand -base64 32`).
  Needed at runtime wherever sign-in is.
  Without any of these three, `/edit` says which are missing, and the public site is unaffected.
- `BLOB_READ_WRITE_TOKEN` and `BLOB_STORE_ID`: the Vercel Blob store for uploaded images (public, set by Vercel when the store is connected).
  Needed at runtime in Production; without the token, uploads go to local disk off Vercel and are unavailable on Vercel.
  `BLOB_STORE_ID` also names the image host the save rules allow.
- The secrets are read only in server code (`lib/auth/index.ts`, `lib/images/`) and never reach the browser or the logs.

To run the editor locally: start a database (`npm run db:dev`, then `db:setup` and `db:seed` with `DATABASE_URL`), set the three sign-in variables in `.env.local`, and open http://localhost:3000/edit with `npm run dev` or `npm run build && npm run start` (port 3000 only; the GitHub OAuth app knows no other local address).
Without `BLOB_READ_WRITE_TOKEN`, uploads land in `.uploads/`.

To test the editor without GitHub: give every variable inline with throwaway values (so `.env.local` is not read for them), mint a session cookie with `createSessionToken` from `lib/auth/session.ts` under the same `SESSION_SECRET`, and set it as `editor-session` on `localhost` in a headless browser.
Drive the real UI at http://localhost:3000/edit; the preview frame is `page.frames()` entry whose address contains `/edit/preview`, and its `window.__descent` shows where the engine is.
Run browser tests headless (`.playwright-mcp/run-headless.mjs`), one at a time: each preview runs the full scene.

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
