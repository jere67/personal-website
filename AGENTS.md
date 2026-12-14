# Personal Website - Agent Instructions

Jeremy Moon's portfolio site (jeremymoon.dev).
It is a Next.js App Router app deployed on Vercel from `main`.

## Commands

```bash
npm run dev      # Dev server on http://localhost:3000 (Turbopack)
npm run build    # Production build (also type checks)
npm run start    # Serve the production build
npm run lint     # ESLint flat config (eslint-config-next core-web-vitals + typescript)
```

There is no test suite.
Verify changes with `npm run build`, `npm run lint`, and a real browser pass over `/`, `/about`, `/projects` and `/experience` at desktop and phone widths.
Lint is expected to stay at zero findings.

## Stack

- Next.js 16 (App Router, Turbopack), React 19.2, TypeScript 6.0.
- Plain CSS in one stylesheet, `app/globals.css`.
  There is no Tailwind and no CSS-in-JS.
- `three` for the 3D scene, used directly (no React renderer).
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

### Code layout

- `data/content.ts`: all site content, typed (profile links, home bio, photographs, about text, projects, roles, education, skills).
- `components/site/`: the pages (`HomePage`, `AboutPage`, `ProjectsPage`, `ExperiencePage`) and their parts.
  Most are server components; the client ones are the project pager and dialog, the roles table, the clock, the two widgets, copy email and `Scene`.
- `lib/assets.ts`: the image base path, the route list and page titles.
- `app/fonts/`: Clash Display, Switzer and B612 Mono, loaded with `next/font/local` in `app/layout.tsx`.
- `public/space/v1/`: textures (`textures/`) and content images (`img/`).

## Assets and the free tier

The site is built to stay inside Vercel's free plan.

- Everything under `public/space/v1/` is served with an immutable one-year cache header (`next.config.js`).
  Never change a file there in place: add it under a new version folder and point `lib/assets.ts` and `lib/descent/kit/formats.js` at it.
- Images do not go through `next/image`: they are already sized and encoded (WebP, AVIF), and the optimizer's monthly quota would add nothing.
  Use `components/site/Img.tsx`.
- Home's images below the first screen are deferred (`data-src`), and the engine requests them when they are needed.
- Phones and touch tablets get a smaller texture set (`lite` in `lib/descent/kit/formats.js`): GPU memory, not download size, is what makes a mobile browser drop a page.
- Skill icons are one sprite, `img/tech-sprite.webp` (9 columns); a skill's `at` in `data/content.ts` is its tile index.

## Styling

- Design tokens are the custom properties at the top of `app/globals.css`.
- Lengths are in `rem`, in tenths of a design pixel (see "Two layouts").
  Do not use `px` for layout, or the frame stops scaling as one piece.
- Motion respects `prefers-reduced-motion`, and hover styles sit behind `@media (hover: hover)`.

## Conventions

- Keep render pure; the React Compiler rules in `eslint-config-next` enforce it.
  Do not call `Math.random()` during render, define components inside other components, or read `ref.current` in dependency arrays.
- Put content in `data/content.ts` rather than hard-coding it in components.
- Prefer native platform features over hand-rolled ones (the project detail is a `<dialog>`), and delete dead code rather than keeping it around.
- Local browser-test scripts live in `.playwright-mcp/`, which is not part of the site; run them headless.

## Environment

No environment variables are needed: both widgets read public endpoints.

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
