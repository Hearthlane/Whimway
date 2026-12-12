# Backlog (auto/finish)

Sorted by priority. `[x]` = fixed and verified (build, lint, type-check, tests, and checked in
the running app); the commit is in brackets. Open items are all P3 or need the owner
(BLOCKED.md).

## P0: crashes, data loss, security holes, build failures

- [x] `npx eslint .` failed on vendored `.claude/` agent scripts (61c7877)
- [x] `npx eslint .` failed after `scripts/build-edge.mjs` because the generated, gitignored
      `supabase/functions/api/index.js` was linted (2f20c4a)

## P1: broken or confusing core flows

- [x] A usual "romantic" taste was applied to family/friends outings: "A romantic afternoon
      for the family", date titles on family plans (0706471)
- [x] Guide restaurant lists ignored the budget and didn't mark over-budget places (f18ec91, 62c1773)
- [x] Plans whose stops have no published prices showed "Free · nothing to pay" (a461d6c)
- [x] "My 2 kids and my wife" was planned as a romantic date for two (8124913)
- [x] All-day outings starting at 10am found no restaurants at all (562d202)
- [x] Guided plans that went through the anchor-retry path kept the picks locked, blocking
      edits (562d202)
- [x] Double-tapping "Plan it" (or any button that opens a screen) pushed two copies; the
      visible guide then ignored taps (56d96ea, 4c3551a)
- [x] Pressing Escape on the guide or plan screen navigated away (Create's listener stayed
      active underneath) (f044446)

## P2: UX, accessibility, responsive

- [x] Admin metrics' write rate limit had been merged into a comment and never ran (0e9bd45)
- [x] All three plan options shared one title; daytime plans got "Slow Dinners" titles (0706471)
- [x] Prices in the guide, Explore, options and plan header always used `$`, wrong outside
      CAD/USD areas (f18ec91, 23cf695)
- [x] Long days: a planner-added restaurant took lunch and pushed the person's pick to the
      afternoon; plan summary could name a dropped stop (562d202)
- [x] Built-in planner could swap in a second escape room next to the first (965b553)
- [x] Photos and map tiles had no alt text on the web (a2ed928)
- [x] Radios/switches had no aria-checked on the web (ebbbcb5)
- [x] Plan toast "Undo"/"Swap it" were 35×20 px on the web (1af7438)
- [x] Magic edit's "why nothing changed" message sat below the fold, behind Apply (5bef8b0)
- [x] Sheets could be taller than a small phone screen, pushing their header off the top (d53ab46)
- [x] Venue photos shared the general 180/hour read allowance per network (images can't send
      the install header) and fell back to drawings mid-session (706733b)
- [x] Onboarding's scrolling area wasn't keyboard-focusable on short screens (d4cde16)
- [x] Labelled containers without a role (loading lists, maps, legs, progress) (d11c6c8)

## P3: polish, cleanup, performance

- [x] Hydration mismatch on the Next home hero with reduced motion (71896a7)
- [x] `next-env.d.ts` tracked but rewritten by every `next dev` (3c4ef5e)
- [x] Garbled duplicate comment in guide/plans (0e9bd45)
- [x] "With something extra" options can go over budget (warning shown) — IDEAS.md #1 (round 29: the extra fits when the picks leave room; an option past the budget now says so)
- [ ] Long days built around picks can end mid-afternoon — IDEAS.md #2
- [ ] Retry path can put the picked restaurant after lunchtime — IDEAS.md #3
- [x] Long venue names ("… - DOWNTOWN TORONTO - EATON") in summaries — IDEAS.md #4 (round 27)
- [x] "A cosy evening date" doesn't set partner — IDEAS.md #5 (round 27)
- [ ] Korean guide tile has no photo (deliberate fallback) — IDEAS.md #6
- [ ] "Make it cheaper" sometimes finds nothing although free places exist; the plan stays
      unchanged with a clear message (`lib/providers/gta-demo.ts` cheaper relevance)
- [ ] "Add dessert" late in an evening (after ~9:30pm) can find nothing open; clear message shown
- [x] Reloading the guide mid-flow restarts it (answers aren't kept) (round 28)
- [ ] Inline Terms/Privacy links in onboarding are 18 px tall (exempt under WCAG 2.5.8 as
      links in a sentence)
- [ ] `rate_hit` uses `search_path = public` where other functions use `''`
      (`supabase/migrations/202611260001_rate_limits.sql`); service-role only
- [ ] `count_plan` can be called by anyone who knows an install id (ids are random)
- [ ] Web bundle: the shared `__common` chunk is 1.97 MB minified (436 KB gzipped). Fine for
      now; route-level splitting could trim first load later
