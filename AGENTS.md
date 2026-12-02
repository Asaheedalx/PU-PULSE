<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# PU-Pulse — Agent & Contributor Guide

## 1. Project purpose

PU-Pulse (Polling Unit Pulse) is an offline-capable electoral support and INEC guidance
prototype built for the **#AI4Elections Hackathon 2026**. It serves voters, prospective
ad-hoc staff, and election-day officials through role-separated portals.

The platform is an **independent prototype**, not an official INEC system. Every portal
must keep the non-endorsement disclaimer and the distinction between this prototype and
official INEC systems. Use synthetic data only.

Authoritative background lives in:

- `README.md` — feature overview and quick start.
- `ARCHITECTURE.md` — topology, API surface, SMS protocol, offline strategy.
- `DATASHEET.md` / `SAFETY_AND_LIMITATIONS.md` — data and safety boundaries.
- `UI_IMPROVEMENT_CHECKLIST.md` — current UI work plan and known debt.

Do not duplicate or contradict those documents here.

## 2. Technology stack

- **Framework:** Next.js 16.4.6 (App Router, Turbopack), React 19.3, TypeScript (strict).
- **Styling:** Tailwind CSS 4.3 using the CSS-first `@import "tailwindcss"` setup and
  `@theme inline` tokens in `src/app/globals.css`. There is **no** `tailwind.config.*`;
  do not add one. Icons are from `lucide-react`.
- **Backend:** Next.js route handlers under `src/app/v1/**`, MongoDB/Mongoose, `unpdf`,
  Nodemailer, Gemini, and `@huggingface/transformers` (browser-side ONNX).
- **PWA/offline:** `public/sw.js`, `public/manifest.json`, and `localStorage` caches.
- **Dev server:** port `8000` (`npm run dev`).

Prefer existing dependencies and plain Tailwind. Do not add a UI library, CSS-in-JS
runtime, animation package, or state-management library for presentation work.

## 3. Routes and responsibilities

| Route | Type | Responsibility |
| :--- | :--- | :--- |
| `/` | Server component | Public evaluation hub that introduces PU-Pulse and links to the four portals. |
| `/field` | Client component | Public Voter Guide and Ad-Hoc Staff Training. Email sign-in/registration, multi-turn AI chat grounded in uploaded INEC manuals. Online-only by design. |
| `/election-day` | Client component | Dedicated Election Day Officer companion. PU Access Code or State → LGA → Ward → PU activation, offline neural triage, deterministic steps, signed 160-character 2G SMS builder, local outbox. |
| `/dashboard` | Client component | Ward Support Desk for RATECH and SPO. Ward-code/demo sign-in, alert queue, alert resolution (SMS reply or site visit), PU code issuance, hard-to-reach units, manual reference. |
| `/admin` | Client component | National/State/LGA ICT command portal. Role-scoped analytics, directory breakdown, officer management, CSV/manual uploads, activity log. |
| `/reset-password` | Client component | Account recovery form using a reset token from email. |
| `/v1/*` | Route handlers | Backend API. **Do not modify for UI work.** |

Important route facts:

- Election-day mode is **`/election-day`**, not `/field?mode=election`.
  `/field` does not read a `mode` query parameter. Do not invent or redirect routes.
- `/field` contains an unreachable legacy officer branch and officer variables. Leave
  that logic alone unless a presentation-only cleanup is explicitly requested; the live
  officer experience is `/election-day`.
- Public landing links must keep pointing to `/field`, `/election-day`, `/dashboard`,
  and `/admin`.

## 4. Architectural and state conventions

- Portal pages are large client components. They own their form state, fetches, and
  localStorage persistence. Keep new UI state local and presentational.
- Data is fetched with relative `fetch('/v1/...')` calls, usually in `useEffect` and
  refresh handlers. Never change endpoints, methods, payloads, or response parsing for
  styling work.
- `src/lib/types.ts` defines shared API/data types. Do not change them for UI reasons.
- Role scoping is derived in the page (RATECH vs SPO, National vs State vs LGA).
  Preserve it exactly.

### localStorage keys — preserve names and formats

| Key | Owner |
| :--- | :--- |
| `pupulse_field_session_v1` | `/field` voter/trainee session |
| `pupulse_election_day_session_v1` | `/election-day` officer session |
| `populse_ward_officer_v1` | `/dashboard` RATECH/SPO session (note the spelling: `populse`) |
| `populse_admin_user_v1` | `/admin` ICT session |
| `pupulse_cached_pus_v1` | Offline Polling Unit cache |
| `pupulse_cached_manual_v1` | Offline INEC manual cache |
| `pupulse_offline_outbox_v1` | Offline SMS outbox |

- `public/sw.js` caches `/field`, `/manifest.json`, and `/v1/polling-units`. Do not
  change cache names, precache lists, fetch strategy, or service-worker registration.
- Offline detection uses `navigator.onLine` plus `online`/`offline` listeners in
  `/field` and `/election-day`. Do not replace it or simulate connectivity.
- AI readiness comes from `loadOfflineNeuralModel()` in `src/lib/neural-triage.ts`.
  Display the existing readiness state; do not alter model loading, scoring, thresholds,
  or fallbacks.
- SMS payloads are produced by `runOfflineTriage()` / the triage engine. Do not change
  packet fields, signing, length limits, queuing, sync, or the `sms:` handoff.

## 5. UI structure and styling conventions

Shared presentational primitives live in `src/components/ui/` (exported from
`@/components/ui`): `Button`, `Card`, `Badge`, `Alert`, `FormField`, `Input`, `Select`,
`Textarea`, and table helpers. They depend on semantic tokens in `src/app/globals.css`.
Keep them purely presentational (no data fetching, no business rules) and reuse them
when touching portal screens.

Baseline visual language already in use (align with it rather than replacing it):

- **Brand green:** `#14532D`; hover `#166534`; tint `#E9EFEA`; border tint `#C5D6C8`.
- **Ink:** `#111827` for primary text; slate-500/600 for secondary; slate-400 for metadata.
- **App backgrounds:** `#F4F6F3` (public/field/admin sign-in) and `#F4F6F8`
  (dashboard/admin shells). These should converge on tokens, not new hex values.
- **Surface:** white cards with a 1px border, `rounded-xl`, `shadow-sm`, and `p-5`/`p-6`.
- **Command sidebar:** `#0F172A` with white PU mark; active nav item is brand green.
- **Status semantics:** emerald = resolved/ready, amber = pending/queued/offline,
  rose/red = error/critical, slate = neutral/unknown, blue = informational.
- **Typography:** Geist via `next/font`; headings bold/tight, body `text-sm`/`text-base`
  for operational content, `text-xs`/`text-[11px]` only for metadata and compact labels.

Design-system rules for new work:

1. Define/consume tokens in `src/app/globals.css` (`@theme inline` or CSS variables).
   Avoid sprinkling new hex values; map legacy hex to tokens where practical.
2. Keep one radius/size/shadow scale across portals. Avoid mixing `rounded-md`,
   `rounded-lg`, and `rounded-xl` for equivalent controls.
3. Buttons: one primary (brand green), one secondary (white/bordered), and destructive
   (rose). Include hover, `focus-visible`, disabled, and loading treatment.
4. Inputs/selects/textareas: persistent labels, 44px-ish touch height on mobile, clear
   focus ring, disabled styling, inline error text with an icon.
5. Badges/status: always pair color with readable text (and an icon where it helps).
6. Tables: keep semantic markup, readable row height, and horizontal containment.
   On narrow screens prefer stacked cards over side-scrolling for alert queues.
7. Maintain a professional operational look. Avoid decorative gradients, heavy shadows,
   oversized marketing cards, animation, or bright color blocks.

## 6. Responsive expectations

- Tailwind breakpoints: `sm` 640px, `md` 768px, `lg` 1024px, `xl` 1280px. Design mobile-first.
- No page should cause horizontal scrolling at 320–390px widths. Contain wide tables,
  long SMS payloads, emails, and file names with `min-w-0`, `break-words`, or scroll
  containers scoped to the table.
- `/dashboard` and `/admin` use fixed shells (`h-screen overflow-hidden` + scrolling
  `<main>`). Preserve that shell behavior and the mobile sidebar drawer.
- `/field` chat uses a viewport-height panel; verify it still works with mobile browser
  chrome and with the on-screen keyboard.
- `/election-day` is a scrolling document; keep its sticky header usable on small screens.
- Desktop tables must remain intact where wide screens support them; mobile alert cards
  are an additional presentation, not a replacement for the desktop table.
- Touch targets should be at least ~44px where practical, especially action buttons and
  icon-only controls.

## 7. Accessibility expectations

- Every form control gets a persistent visible `<label htmlFor>` (placeholders are hints,
  not labels). Keep existing validation rules and messages.
- Icon-only buttons need an accessible name (`aria-label` or visually hidden text).
- Show keyboard focus with `focus-visible` rings using the brand token; do not remove
  outlines without a replacement.
- Never communicate status or error through color alone — include text and/or icon.
- Use semantic elements: `<button>` for actions, `<a>`/`<Link>` for navigation, `<table>`
  with `<th scope="col">` for tabular data, `<main>`/`<header>`/`<nav>` landmarks.
- Use `aria-live="polite"` for transient operational messages where appropriate, and
  associate errors with inputs via `aria-describedby` where practical.
- Meet WCAG AA contrast for text and interactive states. Increase operational body text
  instead of shrinking it; reserve 10–12px for secondary metadata.
- Respect `prefers-reduced-motion` if any transition is added.

## 8. Preservation rules (hard constraints)

This repository is being improved for **presentation only**. Unless the user explicitly
asks for a behavior change:

- Do **not** modify API routes, request payloads, response shapes, database models,
  Mongoose schemas, authentication/authorization, role scoping, or alert resolution.
- Do **not** modify offline storage, service worker, PWA caching, sync behavior, queue
  processing, SMS packet format/signing/delivery, AI initialization/readiness, prompts,
  inference, or election rules.
- Do **not** replace real API/local state with mock data or hardcoded values.
- Do **not** remove information, actions, destinations, or disclaimers to simplify UI.
- Do **not** change localStorage keys, stored object shapes, or `sms:` destinations.
- If a component mixes UI and logic, make the smallest presentation-only edit and keep
  handlers, state transitions, and fetch calls byte-for-byte equivalent where possible.
- Preserve existing demo credentials/labels used by reviewers, and keep all four portal
  links working.

## 9. Development and verification

```bash
npm install
npm run dev        # http://localhost:8000
npx tsc --noEmit   # type check
npx eslint <files> # lint changed files
npm run build      # production build
```

Notes:

- `npm run lint` calls `next lint`, which was removed in Next.js 16. The script currently
  prints the Next CLI help instead of linting. Use `npx eslint <files>` (or
  `npx eslint src`) until the script is intentionally updated.
- Phase 0 baseline: `npx tsc --noEmit` passes. Full-repo `npx eslint .` already reports
  pre-existing errors/warnings (mostly `any` in `src/lib` and `set-state-in-effect` in
  portal effects). Do not introduce new findings; do not “fix” unrelated backend lint.
- A Phase 0 production-build attempt exceeded a 5-minute local timeout. Re-run with a
  generous timeout in Phase 6.
- There is no automated test suite. Manually verify `/`, `/field`, `/election-day`,
  `/dashboard`, `/admin`, and `/reset-password` at desktop and mobile widths.
- Before finishing a phase: re-read the diff, confirm no logic/API changes, run the type
  check and targeted lint, and summarize verification.

## 10. Current UI debt (Phase 0 audit)

- Shared UI primitives now exist in `src/components/ui/`, but most portal screens still
  inline duplicated button/card/badge/input styles and should adopt the primitives
  incrementally during Phases 2–5.
- Two near-identical app backgrounds (`#F4F6F3`, `#F4F6F8`) and two border families
  (`#E2E8E4`/`#D1D9D3` vs `slate-200`) are used inconsistently.
- Heavy reliance on `text-xs` (10–12px) for operational content in dashboard/admin.
- Zero `<label>` elements across the app; all 21 inputs rely on placeholders.
- Zero `aria-label`s; several icon-only buttons (refresh, close drawer, send) lack names.
- `/dashboard` alert table is horizontally cramped on phones; no mobile card view.
- Status indicators are limited and inconsistently placed; AI/offline/queued state is
  not surfaced consistently between `/field` and `/election-day`.
- `/reset-password` uses a dark standalone theme that does not match the light portals.
- Landing page leads with hackathon/evaluation framing rather than portal selection.
