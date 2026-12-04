# Changelog (auto/finish)

One line per fix, oldest first.

- 61c7877 Lint: skip vendored agent skill scripts in `.claude/` (lint was red).
- 71896a7 Home hero: same initial state on server and client (no hydration mismatch with reduced motion).
- 3c4ef5e Stop tracking `next-env.d.ts`, which `next dev` rewrote on every run.
- 0e9bd45 API: admin metrics applies its write rate limit again (the call was inside a comment).
- 0706471 Planner copy: "romantic" taste only on dates; daytime titles skip dinner words; options get distinct titles.
- f18ec91 Guide lists: in-budget places first, over-budget ones marked; prices in the area's currency.
- 23cf695 Explore, options and plan screens show prices in the area's currency.
- a2ed928 Web: decorative photos and map tiles get empty alt text.
- ebbbcb5 Web: radios and switches expose aria-checked.
- 1af7438 Plan toast: Undo and Swap get a full-size tap target on the web.
- a461d6c Plans with unpriced stops no longer read as "Free".
- 8124913 A partner plus kids is a family outing for everyone, not a date for two.
- 562d202 Long outings: meal lists check lunch/dinner time; picks take the mealtime; stray second meals dropped; summaries match stops; picks stay editable.
- 965b553 Built-in planner never swaps in a second stop of the same kind.
- 56d96ea A double tap opens a screen once.
- 4c3551a Double-tap guard reads the router at call time (fixes back/replace).
- f044446 Web: Escape closes Create only while Create is in front.
- 5bef8b0 Magic edit: the reason nothing changed is shown next to Apply.
- d53ab46 Sheets never grow taller than the screen.
- 706733b API: venue photos get their own hourly allowance (`HOURLY_PHOTO_LIMIT`, default 600).
- d4cde16 Onboarding's scrolling area is keyboard-reachable on short screens.
- 62c1773 Guide lists: known in-budget places before unpriced ones.
- d11c6c8 Web accessibility: labelled containers get a role.
- 2f20c4a Lint: skip the generated edge-function bundle.
