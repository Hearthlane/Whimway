# Final report: auto/finish

Branch `auto/finish`, based on `origin/guided-planner` at 8ace594: 24 small commits, each one
fix, plus one commit adding these reports. Nothing was deployed, no migration was run, no secrets were touched.

## Where things stand

| Check | Result |
| --- | --- |
| `npx tsc --noEmit -p .` | pass |
| `npx eslint .` | pass, 0 problems (was failing) |
| `npx vitest run` | pass, 228 tests (was 217; 11 added) |
| `cd mobile && npx tsc --noEmit && npx expo lint` | pass |
| `npx next build` | pass |
| `node scripts/build-edge.mjs` | pass |
| `npx expo export --platform web` | pass |
| `npx playwright test` (Next site) | pass, 15 journeys, no hydration warning (there was one) |
| App walkthrough, 375×667, 390×844, 768, 1440 | no horizontal scroll, no page errors, no axe WCAG A/AA violations, focus ring on every stop |

Audit passes 5 and 6 in a row found nothing above P3. Every flow in AUDIT.md was checked by
hand (scripted browser) against the live API with real Google Places.

**One big caveat:** the Claude planner itself was not run. Its key isn't loaded in this
container, so every live plan came from the built-in planner. See "Needs you" below.

## What was fixed

### P0
- Lint was red: vendored agent scripts in `.claude/`, and later the generated edge bundle,
  were being linted. Both excluded (61c7877, 2f20c4a).

### P1 (core flows)
- **Family outings read as dates.** "With my 2 kids and my wife" became "a romantic
  afternoon for the two of you"; a usual "romantic" taste was applied to family and friends
  outings. Kids/family now make it a family outing for everyone; "romantic" applies only to
  dates (8124913, 0706471).
- **Budget ignored when choosing places.** For "under $30 each", a $30–60 restaurant was
  listed first and nothing was marked. Lists now show known in-budget places first, then
  unpriced, then over budget, which are marked "Over your budget ($30 each)" (f18ec91, 62c1773).
- **"Free" for unknown prices.** A plan whose stops have no published prices said
  "Free · nothing to pay". It now says "Varies · prices not listed" (a461d6c).
- **All-day plans dead-ended.** "All day Saturday from 10am" found no restaurants because
  lists checked opening at 10am. Meal lists on long outings now check lunch or dinner time
  (562d202).
- **Picks stayed locked** on guided plans built through the retry path, so they couldn't be
  edited (562d202).
- **Double-tap froze the guide.** A double tap on "Plan it" (or any button opening a screen)
  pushed two copies; the visible one ignored taps. Pushes are now guarded app-wide
  (56d96ea, 4c3551a).
- **Escape navigated away** from the guide and plan screens on the web (f044446).

### P2 (UX, accessibility, responsive)
- Long days: the person's chosen restaurant now takes the mealtime; a planner-added second
  meal outside mealtimes is dropped; summaries always match the stops (562d202).
- Distinct titles per option; no "Slow Dinners" on a lunch plan (0706471).
- Prices use the area's currency everywhere (f18ec91, 23cf695).
- No second escape room swapped in next to the first (965b553).
- Venue photos get their own rate allowance (`HOURLY_PHOTO_LIMIT`, default 600/hour per
  network); before, a single session could exhaust the shared read limit and photos fell
  back to drawings (706733b).
- Magic edit shows why nothing changed next to Apply (5bef8b0); sheets fit small phones (d53ab46).
- Accessibility: alt text on photos and map tiles (a2ed928), aria-checked on radios/switches
  (ebbbcb5), 44 px toast actions (1af7438), keyboard-reachable onboarding scroll (d4cde16),
  roles on labelled containers (d11c6c8).
- Admin metrics' rate limit had been commented out by accident (0e9bd45).

### P3
- Hydration warning on the Next home page with reduced motion (71896a7).
- `next-env.d.ts` untracked as the Next docs advise; it no longer dirties the tree (3c4ef5e).

## Decisions made for you

All in DECISIONS.md. The ones worth a glance:
1. Budget stays a soft preference (a hard ceiling would exclude every unpriced activity);
   the guide orders and labels by budget instead.
2. Kids or family words make an outing a family one even with a partner mentioned; "kids"
   without a number counts as two.
3. Meal lists on long outings check 12:00 or 18:30.
4. Photos have a separate, configurable hourly ceiling (600) because each is a paid Google call.
5. `next-env.d.ts` is no longer committed.

## Needs you (BLOCKED.md)

1. **Run the Claude planner live.** Start a new session on the `whimway` environment (the
   saved `ANTHROPIC_API_KEY` reaches new sessions only) and judge Claude's plans, latency and
   cost per plan. In these containers, start the API with `env -u ANTHROPIC_BASE_URL …`.
2. **Supabase sign-in and cloud saving** weren't reachable from this container (proxy 502).
   Check email-code sign-in, cloud plans, token share links and account deletion from a
   normal network.
3. **Native iOS/Android** pass on a device; only the web build was exercised.
4. **Apply `202611260001_rate_limits.sql`** before deploying the Supabase Edge Function.

## Left out of scope (IDEAS.md)

Budget-aware "something extra", filling long days fully, keeping meal timing in the retry
path, shorter venue names in copy, "a date" in prose, a Korean tile photo, a price table for
unpriced activity chains.

## How to review and merge

1. `git fetch origin && git log --oneline origin/guided-planner..origin/auto/finish`: 24
   fix commits with plain messages, plus the reports commit; review them one by one.
2. Start with the planner changes (`lib/intent.ts`, `lib/planner.ts`, `lib/arc.ts`,
   `lib/providers/gta-demo.ts`) and their tests (`tests/needs.test.ts`, `tests/arc.test.ts`),
   then the app changes (`mobile/src/app/guide.tsx`, `mobile/src/lib/nav.ts`).
3. Run the checks in the table above.
4. Merge `auto/finish` into `guided-planner` (fast-forward is possible: it was branched
   from the tip), or open a PR from `auto/finish` to `guided-planner`. Nothing here
   requires a migration or new secret; `HOURLY_PHOTO_LIMIT` is optional.
