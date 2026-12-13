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
Verify changes with `npm run build`, `npm run lint`, and a real browser pass over `/`, `/about` and `/projects` at desktop and mobile widths.
Lint is expected to stay at zero findings.

## Stack

- Next.js 16 (App Router, Turbopack), React 19.2, TypeScript 6.0.
- Tailwind CSS v4, configured CSS-first in `app/globals.css` (there is no `tailwind.config.*`).
- `motion` for animation; import from `motion/react`, not `framer-motion`.
- `three`, `@react-three/fiber`, `@react-three/drei` and `three-globe` for the 3D star field, globe and About page planets.
- AOS for scroll reveals, `next-themes` for theming, `@vercel/analytics` (imported from `@vercel/analytics/next`).

### Version holds

- TypeScript stays on 6.0: `eslint-config-next` and `typescript-eslint` require `<6.1`.
- ESLint stays on 9: `eslint-plugin-react`, `eslint-plugin-import` and `eslint-plugin-jsx-a11y` (bundled by `eslint-config-next`) do not support ESLint 10 yet.
- `@react-three/fiber` stays on 9.7 and React on 19.2.
  Fiber 9.8 tears the `Canvas` down in an insertion-effect cleanup inside the parent commit, and drei's `<Html>` (the About page planet labels) then unmounts its own React root synchronously, which throws `removeChild ... not a child of this node` when navigating away from `/about`.
  Fiber 9.8 is also the first line that supports React 19.3, so lift both holds together once drei ships a fix, then re-test leaving `/about` via client navigation.
- Node.js is pinned to 26.x through `engines.node` in `package.json`, which Vercel uses ahead of the dashboard setting.
  Keep `@types/node` on the same major, and move both together.
- The `THREE.Clock ... deprecated` console warning comes from inside `@react-three/fiber`; it goes away with a future fiber release, not with a change here.

## Architecture

Routes:

- `/` (`app/page.tsx`): single-page portfolio composed of `Hero`, `Grid`, `Experience`, `Projects`, `Education`, `Skills` and `Footer`, wrapped in `TracingBeam`.
- `/about` (`app/about/`): long-form about page with a 3D "interests" orbit scene and music section.
- `/projects` (`app/projects/`): full project archive by category with a modal detail view.
- `/api/now-playing`: server route behind the footer music widget, cached for 30 seconds.
  It reads the public ListenBrainz feeds for `jere67`, which need no key: the playing-now feed first, then the latest listen as "Last Played".
  ListenBrainz imports Spotify plays from every device through its own Spotify connection, managed at listenbrainz.org/settings/music-services/details/ with "Record listening history" on.
  The importer reaches each user only every so often, so live plays rarely show and "Last Played" can lag by an hour or more.
  Spotify's own API needs Premium and SoundCloud's needs Artist Pro, which is why the site does not call them.
- `/api/wakatime`: server route that reads the public WakaTime all-time stats for `@jere67`, cached for an hour.
  WakaTime rejects API keys outside editor plugins, so the route uses no credentials and relies on the profile's coding activity staying public.

Layout:

- `app/layout.tsx` renders the `StarsCanvas` background (`components/Background.tsx`), the theme provider and Vercel Analytics.
- `app/provider.tsx` wraps `next-themes` (default theme is dark) and initializes AOS with `once: false`, so `data-aos` sections re-hide when scrolled out of view.

Code layout:

- `data/index.ts`: site content (nav items, hero roles, experience, featured projects, coursework, skills, social links).
- `app/projects/data/index.ts`: the extended project archive used by `/projects`.
- `data/globe.json`: country polygons for the globe.
- `components/`: page sections.
- `components/ui/`: building blocks, several originally derived from Aceternity UI and since customized (`Globe`/`GridGlobe`, `TracingBeam`, `StacksCard`, `Navbar`, `CodingHours`, `NowPlaying`, `AnimatedSignature`, `AmbientLighting`, `SectionHeader`, `Star`).
- `hooks/`: `useDetroitTime`, `useOutsideClick`.
- `utils/cn.ts`: `cn()` merges class names with `clsx` + `tailwind-merge`; use it for conditional classes.
- `public/`: images (projects, logos, tech icons, music art, personal photos).

## Styling

- Theme tokens live in the `@theme` block of `app/globals.css`.
  `border`, `background` and `foreground` read HSL variables that switch under `.dark`.
- Tailwind exposes every palette color as a CSS variable, for example `var(--color-emerald-500)`.
- Tailwind v4 differences that matter here:
  - An explicit `leading-*` now beats the line-height of a responsive `text-*` size.
    To set both at a breakpoint, use the slash form, for example `md:text-2xl/8`.
  - `space-x-*` and `space-y-*` now set `margin-bottom`/`margin-right` with zero specificity, so a child's own margin wins over them.
  - Buttons default to `cursor: default`; `globals.css` restores `cursor: pointer`.

## Conventions

- Keep render pure; the React Compiler rules in `eslint-config-next` enforce it.
  Do not call `Math.random()` during render, define components inside other components, or read `ref.current` in dependency arrays.
- Put content in the data files rather than hard-coding it in components.
- Use `next/image` for images.
- Prefer native platform and library features over hand-rolled ones, and delete dead code rather than keeping it around.

## Environment

No environment variables are needed: both widgets read public endpoints.

When an upstream call fails, the API routes return 500 and log the upstream status and error.
The widgets then fall back to `--` hours and "System Idle".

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
