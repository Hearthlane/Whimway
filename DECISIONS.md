# Decisions made on the owner's behalf (auto/finish)

Each is the most conventional option where the brief left room. Easy to reverse.

1. **Branch base.** `auto/finish` starts from the latest `origin/guided-planner` (8ace594,
   "site moves to Cloudflare Workers"), not `main`: it is the active branch with open PR #4.
2. **Lint scope.** `.claude/**` (vendored agent skill scripts, not app code) is excluded from
   ESLint, like `mobile/**` already was. The app code itself had no lint problems.
3. **`next-env.d.ts` untracked.** The bundled Next 16 docs say it should not be committed;
   `next dev` rewrote it on every run. Type-checking passes without it on a fresh clone.
4. **Budget stays a soft preference.** "Under $30 each" is still not a hard ceiling (a hard
   one would exclude every place with no published price, which is most activities). Instead
   the guide lists in-budget places first and marks the rest "Over your budget"; the plan's
   existing over-budget notice stays.
5. **"Over budget" means the top of the published range is above the per-person budget**,
   the same rule the planner's OVER_BUDGET warning already used.
6. **A usual "romantic" mood applies only to dates.** It is dropped from family, friends and
   solo outings unless the person types it in the prompt.
7. **Kids or family words make it a family outing** even when a partner is also mentioned;
   "kids" with no number counts as two children.
8. **Meal lists on long outings** check opening at lunch (12:00) or dinner (18:30) when the
   outing starts at least an hour before and runs 90 minutes past that time. Brunch and
   dessert lists still check the start time.
9. **A planner-added second meal outside any mealtime is dropped** only when the person
   picked their own restaurant; otherwise the planner's original behaviour stands.
10. **Unpriced plans** show "Varies · prices not listed" instead of "Free"; partly priced
    plans show the known range with a "+".
11. **Decorative images get empty alt text** (they sit inside labelled buttons and cards)
    rather than descriptive alt text, so screen readers don't read the venue twice.
12. **Inline Terms/Privacy links** in onboarding copy keep their size: WCAG 2.5.8 exempts
    links inside a sentence.
13. **Commit trailers** use this session's link (the brief's earlier session link was for a
    previous session).
