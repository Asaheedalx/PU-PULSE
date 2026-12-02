# PU-Pulse UI/UX Implementation Checklist

Phase 0 audit — based on the current codebase (Next.js 16.4.6, Tailwind 4, no shared UI
components). This is a UI-only plan. No API, auth, offline, AI, or SMS logic may change.

## Audit summary

| Area | Finding | Files |
| :--- | :--- | :--- |
| Design tokens | No semantic tokens in use; ~16 hardcoded hex colors and two app backgrounds (`#F4F6F3`, `#F4F6F8`) | `src/app/globals.css`, all portal pages |
| Typography | `text-xs` dominates; 10–12px used for operational content, not just metadata | `dashboard`, `admin`, `election-day`, `field` |
| Cards/borders/radii | Mixed border families (`#E2E8E4`/`#D1D9D3` vs `slate-200`) and radii (`md`/`lg`/`xl`) for equivalent surfaces | all pages |
| Shared components | None; duplicated buttons, cards, badges, inputs | all pages |
| Forms | 21 inputs/selects/textareas, **0 labels**, placeholder-only; inconsistent focus/disabled/error styles | all pages |
| Accessibility | 0 `aria-label`s; icon-only refresh/close/send buttons; no visible skip/link focus treatment; status often color-only | `dashboard`, `admin`, `election-day`, `field` |
| Mobile | Dashboard alert table is cramped; long SMS/email strings can overflow; fixed shells need verification | `dashboard`, `admin`, `election-day` |
| Status indicators | Connectivity exists in field/election-day headers; AI readiness exists as state but is not surfaced; outbox sync state is minimal | `field`, `election-day` |
| Landing page | Leads with hackathon/evaluation framing and technical detail instead of portal choice | `src/app/page.tsx` |
| Reset password | Dark standalone theme inconsistent with light portals | `src/app/reset-password/page.tsx` |
| Route note | Live officer portal is `/election-day`; `/field?mode=election` is not implemented | `src/app/field/page.tsx`, `src/app/election-day/page.tsx` |

## Phase 1 — Design system foundation ✅

- [x] Add semantic tokens in `src/app/globals.css`: canvas, surface, elevated surface,
      text primary/secondary/muted, border, brand, brand-hover, brand-tint, info, success,
      warning, danger; radii and shadow scale.
- [x] Map existing brand values (`#14532D`, `#E9EFEA`, `#F4F6F3`, `#0F172A`, etc.) to tokens
      without changing the visual identity.
- [x] Create presentational primitives under `src/components/ui/`: button, card, badge/status
      badge, field/label wrapper, input, select, textarea, table shell (only if reused).
- [x] Standardize button variants/sizes, card padding, badge semantics, focus rings, disabled
      and loading states.
- [x] Keep primitives free of data fetching and business logic; do not add dependencies.

Delivered: `src/lib/cn.ts`; `src/components/ui/{button,card,badge,alert,form-field,input,select,textarea,table,form-styles,index}.ts(x)`;
`src/app/globals.css` token layer; `src/app/layout.tsx` base surface classes.

Phase 1 verification: `npx tsc --noEmit` passed; targeted `npx eslint` passed; all six
routes returned HTTP 200 under the dev server; compiled CSS contains the new semantic
color, spacing, radius, shadow, and control-state utilities.

## Phase 2 — Public landing page (`src/app/page.tsx`) ✅

- [x] Lead with a clear PU-Pulse headline and one-sentence purpose.
- [x] Make the four portal choices the primary content: audience, task, and obvious action.
- [x] Keep portal destinations unchanged (`/field`, `/election-day`, `/dashboard`, `/admin`).
- [x] Move hackathon/evaluation/technical notes (HMAC, ONNX, temperature, architecture note)
      into a secondary “About this prototype” area.
- [x] Preserve the independent-prototype/INEC non-endorsement disclaimer and demo credentials.
- [x] Verify 320px–desktop layouts and keyboard order.

Delivered: portal-first hero and four role cards using the shared design system; secondary
“How it supports the field” section; “About this prototype” section with the INEC
non-endorsement warning, production role-isolation note, route paths, safeguards, and a
collapsible technical-notes panel for evaluators.

Phase 2 verification: `npx tsc --noEmit` passed; targeted `npx eslint` passed; `/` returned
HTTP 200; all four portal links, demo credentials, and the disclaimer are present. Layout
is structurally clear at narrow widths (single-column grid, no fixed-width cards, long
codes use `break-all`, full-width actions); keyboard order follows brand header → four
portal links → technical-notes summary → footer.

## Phase 3 — Ward dashboard (`src/app/dashboard/page.tsx`) ✅

- [x] Raise body text to `text-sm`/`text-base`; keep metadata at `text-xs` and timestamps
      readable.
- [x] Enlarge form labels/field text in sign-in, reply, code issuance, and search.
- [x] Desktop (`lg+`): keep the existing alert table and selection behavior.
- [x] Mobile (`< lg`): render alerts as stacked cards showing PU ID, issue, channel,
      severity if available, status, timestamp, and the same selection action.
- [x] Keep `selectedAlert`, filters, resolution handlers, and data sources unchanged.
- [x] Verify no horizontal scrolling at 320–390px and that resolution buttons remain usable.

Delivered: token-based sign-in, shell, header, sidebar, stat cards, desktop alert table, mobile
alert cards, detail/resolution panel, PU code issuance, priority units, and INEC manual search.
All form controls now have persistent visible labels. Status uses text + icon + color; long
IDs and codes use `break-all`; mobile cards use `aria-pressed`; icon-only controls have names.

Phase 3 verification: `npx tsc --noEmit` passed; `/dashboard` returned HTTP 200; compiled CSS
contains the new responsive/sticky/breakpoint utilities. Targeted ESLint reports only the
three pre-existing dashboard findings noted in Phase 0 (`set-state-in-effect` ×2 and one
`any` in the existing tab handler); no new findings. Narrow-width audit found no fixed-width
containers: mobile grids are single-column, the desktop table is hidden below `lg`, long
content wraps, and resolution controls stack full-width.

## Phase 4 — Field and Election Day status visibility ✅

- [x] `/field`: consistent connectivity badge with icon + text; expose existing model
      readiness only if it is meaningful to the voter/trainee chat.
- [x] `/election-day`: connectivity, offline-model readiness, signed-SMS outbox count, and
      per-item synced/saved state as consistent status badges.
- [x] Place status indicators predictably (header + relevant panel) and keep them readable
      on mobile.
- [x] Use only existing state (`isOnline`, `aiReady`, `outbox`, manual cache); do not alter
      detection, model loading, queueing, or sync logic.

Delivered: shared badges now show connectivity in the `/field` header and chat panel, with an
offline notice in the chat when applicable. `/election-day` shows connectivity, offline
model readiness, and outbox count in the sticky header; its activation gate shows connectivity
and model readiness; the saved outbox panel shows the waiting count and per-item
Saved/Synced badges. Long status groups wrap on mobile, channel/severity badges replace the
old raw status text, and outbox rows wrap instead of clipping.

Phase 4 verification: `npx tsc --noEmit` passed; `/field` and `/election-day` returned HTTP
200; compiled CSS contains the new status/outbox utilities. Targeted ESLint reports only the
pre-existing `set-state-in-effect` findings in both pages and the pre-existing unused-symbol
warnings in `/field`; no new findings. The diff contains no fetch, localStorage, model-loading,
triage, queueing, or sync changes.

## Phase 5 — Forms and interaction states

- [ ] Add persistent visible labels and `htmlFor`/`id` pairs to every input, select, and
      textarea in `/field`, `/election-day`, `/dashboard`, `/admin`, `/reset-password`.
- [ ] Standardize default/focus/disabled/invalid styles; preserve validation messages and
      submission handlers.
- [ ] Standardize button sizes, hover/focus/disabled/loading states; add `aria-label` to
      icon-only controls.
- [ ] Mark required fields visually without changing validation rules.
- [ ] Align `/reset-password` with the light portal theme while keeping its token flow.
- [ ] Verify keyboard-only submission, error announcement, and contrast.

## Phase 6 — Consistency and verification

- [ ] Review all six routes side by side for typography, spacing, color, radius, and status
      language.
- [ ] Check mobile overflow, sticky headers, drawer behavior, and desktop tables.
- [ ] Confirm every existing action, link, demo credential, disclaimer, and data field remains.
- [ ] Run `npx tsc --noEmit`, targeted `npx eslint <changed files>`, and `npm run build`.
- [ ] Diff-review for accidental logic/API/auth/offline/SMS changes.

## Baseline commands (Phase 0)

- `npx tsc --noEmit` — passed.
- `npx eslint .` — 36 pre-existing errors / 26 warnings (mostly `any` in `src/lib` and
  `react-hooks/set-state-in-effect` in portal effects). Do not expand this baseline.
- `npm run lint` — not functional: `next lint` was removed in Next.js 16; use `npx eslint`.
- `npm run build` — not verified in Phase 0; local attempt exceeded 5 minutes. Re-run in Phase 6.
