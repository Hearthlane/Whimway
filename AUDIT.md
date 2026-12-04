# Whimway audit (auto/finish)

Written by the autonomous finishing pass. It lists what the app does, how it is built, every
flow that was exercised, and every issue found, with file paths. Fixes and their status are
tracked in BACKLOG.md; one line per fix is in CHANGELOG-AUTO.md.

## What the app does

Whimway turns a vague idea ("Saturday afternoon with the kids, under $30 each") into a
concrete outing in the Greater Toronto Area: two to six real places in order, with times,
walking/transit/driving legs, opening-hours checks and a per-person cost range. People can
reshape a plan in plain words (Magic edit), swap or add stops, save, share a link, add it to
a calendar and rate it afterwards. A guided flow asks a few questions (food, something to
do, who, when, getting around) and offers three timetables to choose from.

## Tech stack

| Part | Path | Stack |
| --- | --- | --- |
| App (iOS, Android, web) | `mobile/` | Expo SDK 58, React Native 0.88, Expo Router, Reanimated, expo-image |
| API + web site + share pages | `app/` | Next.js 16 (App Router), one catch-all route `app/api/[...path]/route.ts` |
| Shared domain logic | `lib/` | TypeScript, zod schemas, luxon; used by the API and the app (`@shared/*`) |
| Recommenders | `lib/providers/` | Claude (`claude.ts`, default when `ANTHROPIC_API_KEY` is set), OpenAI (`ai.ts`), built-in heuristic (`gta-demo.ts`) |
| Places, routes, maps | `lib/providers/google.ts` | Google Places (New), Routes, Map Tiles, Static Maps; key stays on the server |
| Data | `supabase/migrations/` | Postgres with row-level security; email-code sign-in |
| Hosting (planned) | `docs/deploy-*.md`, `mobile/wrangler.jsonc`, `scripts/build-edge.mjs` | Cloudflare Pages/Workers for the app, Supabase Edge Function for the API (Vercel also documented) |

## Screens and flows (all walked in the running app)

Checked at 375, 390, 768 and 1440 px wide in the Expo web build, against the live API with
real Google Places (no demo data). The AI recommender was not available (no Claude key in
this container), so plans came from the built-in planner; see BLOCKED.md.

| Flow | Where | Result |
| --- | --- | --- |
| Onboarding (who, vibes, getting around, area, budget, account) | `mobile/src/app/onboarding.tsx` | Works; auto-advances on single choices |
| Home feed, first-run card, people | `mobile/src/app/(tabs)/index.tsx`, `mobile/src/home/*` | Works |
| Explore: search, categories, place sheet, plan around a place | `mobile/src/app/(tabs)/discover.tsx` | Works; images lacked alt text (fixed) |
| Typed prompt → guide questions → three options → plan | `create.tsx`, `guide.tsx`, `options.tsx` | Works; several planning bugs found (below, fixed) |
| Surprise me | `create.tsx` | Works |
| Plan screen: timetable, map, stop details, Add a stop | `mobile/src/app/plan/[id].tsx`, `mobile/src/plan/*` | Works |
| Magic edit ("make it cheaper", "add dessert") | `mobile/src/plan/MagicEdit.tsx`, `lib/magic-edit.ts` | Works |
| Save, share link, recipient view, calendar file | plan screen, `mobile/src/app/s/[id].tsx`, `p.tsx` | Works (see flows log) |
| Saved: delete with confirmation, plan again | `mobile/src/app/(tabs)/saved.tsx` | Works |
| History and activity, clear history | `history.tsx`, `activity.tsx` | Works |
| Profile and settings (text size, alcohol-free, export, sign-in) | `(tabs)/profile.tsx`, `settings.tsx` | Works; sign-in could not be completed (Supabase unreachable from this container) |
| Plus paywall (off by default) | `plus.tsx` | Renders; radios lacked aria-checked (fixed) |
| Import a shared link | `import.tsx` | Renders |
| Unknown route | `+not-found.tsx` | Friendly page with a way home |
| Next.js web site, share pages, admin | `app/`, `components/` | 15 Playwright journeys pass (`e2e/journeys.spec.ts`) |

Edge cases exercised: empty prompt, 1,500-character prompt, double-tapping "Plan it" and an
option, going offline mid-plan, reloading mid-plan, reloading a plan, opening a deleted
plan's URL, opening a share link in a fresh browser, keyboard-only navigation (focus ring on
every stop), horizontal overflow at every width (none found).

## Baseline (before fixes)

| Check | Result |
| --- | --- |
| `npx tsc --noEmit -p .` | pass |
| `npx eslint .` | **fail**: 2 errors, 185 warnings, all in vendored agent skill scripts under `.claude/` |
| `npx vitest run` | pass (217 tests) |
| `cd mobile && npx tsc --noEmit && npx expo lint` | pass |
| `npx next build` | pass |
| `node scripts/build-edge.mjs` | pass |
| `npx expo export --platform web` | pass |
| `npx playwright test` (Next site, demo mode) | pass (15), with a React hydration warning on `/` |

## Issues found

Priority: P0 crash/data loss/security/build, P1 broken or confusing core flow, P2 UX,
accessibility, responsive, P3 polish.

| # | P | Issue | Where |
| --- | --- | --- | --- |
| 1 | P0 | `eslint .` fails on vendored `.claude/` scripts, so lint is red | `eslint.config.mjs` |
| 2 | P2 | Admin metrics' rate limit never ran: the call was on the same line as a comment | `app/api/[...path]/route.ts` (admin/metrics) |
| 3 | P1 | A usual "romantic" taste was applied to family and friends outings ("A romantic afternoon for the family", "Skyline & Slow Dinners" for a lunch) | `lib/intent.ts` (`buildRequest`), `lib/providers/gta-demo.ts` (titles) |
| 4 | P1 | Guide restaurant lists ignored the budget: a $30–60 place listed first for "under $30 each", nothing marked over budget | `mobile/src/app/guide.tsx`, `lib/planner.ts` (`options`) |
| 5 | P2 | All three options shared one title | `lib/providers/gta-demo.ts` |
| 6 | P2 | Prices in the guide, Explore, options and plan header always used `$`/CAD, wrong for non-CAD areas (Shibuya) | `guide.tsx`, `(tabs)/discover.tsx`, `options.tsx`, `plan/[id].tsx` |
| 7 | P1 | A plan whose stops have no published prices showed "Free · nothing to pay" | `plan/[id].tsx`, `options.tsx` |
| 8 | P1 | "My 2 kids and my wife" was read as a romantic date for two | `lib/intent.ts` (`interpret`) |
| 9 | P1 | All-day outings (10am start) found no restaurants: lists checked opening at the start time, not lunch | `lib/planner.ts` (`options`), `app/api/[...path]/route.ts` |
| 10 | P2 | Long days: a planner-added restaurant took lunch and pushed the person's own pick to mid-afternoon (two meals back to back) | `lib/arc.ts` (`arrange`) |
| 11 | P2 | A plan's summary could name a stop that had been dropped | `lib/planner.ts` (`generate`) |
| 12 | P1 | Guided plans built on the retry path kept the person's picks locked, blocking edits to them | `lib/planner.ts` (`generate`, anchor retry) |
| 13 | P2 | Built-in planner could add a second escape room when swapping a closed stop | `lib/providers/gta-demo.ts` |
| 14 | P2 | Photos and map tiles had no alt text on the web (expo-image ignores `alt`) | `PlaceImage.tsx`, `StopCard.tsx`, `Plans.tsx`, `guide.tsx`, `RouteMap.web.tsx` |
| 15 | P2 | Radios and switches had no `aria-checked` on the web (Plus plans, area picker, alcohol-free) | `plus.tsx`, `create.tsx`, `(tabs)/profile.tsx` |
| 16 | P2 | Plan toast "Undo"/"Swap it" were 35×20 px tap targets on the web | `plan/[id].tsx` |
| 17 | P3 | Hydration mismatch on the Next home hero with reduced motion | `components/home.tsx` |
| 18 | P3 | `next-env.d.ts` is tracked but regenerated by `next dev` on every run | `.gitignore` |
| 19 | P3 | Garbled duplicate comment in guide/plans | `app/api/[...path]/route.ts` |

Found in later passes:

| # | P | Issue | Where |
| --- | --- | --- | --- |
| 20 | P1 | Double-tapping "Plan it" (or any button that opens a screen) pushed two screens; the visible guide then ignored taps | every `router.push` in `mobile/src` → `mobile/src/lib/nav.ts` |
| 21 | P1 | Escape on the guide or plan screen navigated back (Create's window listener stayed active underneath) | `mobile/src/app/create.tsx` |
| 22 | P2 | Magic edit's failure message sat below the fold behind Apply | `mobile/src/plan/MagicEdit.tsx` |
| 23 | P2 | Sheets could be taller than a 667 px screen; header pushed off the top | `mobile/src/ui/kit.tsx` (`Sheet`) |
| 24 | P2 | Venue photos shared the 180/hour read limit per network and fell back to drawings mid-session | `lib/server/security.ts`, `app/api/[...path]/route.ts` |
| 25 | P2 | Onboarding scroll area not keyboard-focusable on short screens (axe scrollable-region-focusable) | `mobile/src/app/onboarding.tsx` |
| 26 | P2 | `aria-label` on role-less containers (loading lists, maps, legs, progress) | `guide.tsx`, `discover.tsx`, `RouteMap*.tsx`, `Timetable.tsx`, `StopCard.tsx`, `Plans.tsx`, `activity.tsx`, `index.tsx`, `onboarding.tsx` |
| 27 | P0 | `eslint .` fails after building the edge function (generated bundle linted) | `eslint.config.mjs` |

All 27 are fixed; open P3 items are in BACKLOG.md.

## Security review (no issues above P3)

- Every account route (`plans`, `share`, `taste`, `profile`, `feedback`, `account`) calls
  `requireUser()`; every table has row-level security limiting rows to `auth.uid()`.
- Shared plans are read through a security-definer function by an unguessable token and are
  redacted (`publicSpec`).
- POST/DELETE require same-origin or the native-app header (`sameOrigin`), inputs are
  validated with zod, and admin routes need `ADMIN_KEY` compared in constant time.
- The billing webhook function checks a hashed secret; rate counters are service-role only.
- P3 notes: `rate_hit` uses `search_path = public` where the other functions use `''`;
  `count_plan` is callable by anyone with an install id (could inflate someone's monthly
  count if they knew it; ids are random).
