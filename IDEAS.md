# Ideas left out of scope (auto/finish)

Bigger than polish, so not done here.

1. **Budget-aware extras on guided plans.** "With something extra" can push a plan over the
   person's budget (the warning shows, but the extra stop could be chosen to fit). Needs a
   look at how `alternatives()` raises the budget around picks (`lib/planner.ts`).
2. **Fill long days properly.** A 10-hour day built around two picks can end mid-afternoon:
   picks are not stretched and others stretch at most 1.8×. A planner that adds stops until
   the day is used (and puts dinner at dinnertime) would fit "all day" requests better.
3. **Retry path keeps meal timing.** When the first schedule fails, the anchor retry tries
   fixed orders and can put the picked restaurant after lunchtime.
4. **Shorter venue names in copy.** Google names like "INBLACK Escape Room - DOWNTOWN
   TORONTO - EATON" read badly in summaries; strip branch suffixes and shouting caps for
   display.
5. **"A date" in prose.** "A cosy Saturday evening date" doesn't set the partner companion
   (only "date night", "my date", "first date" do).
6. **Korean tile photo.** The guide shows a plain tile for Korean food; add a licensed photo.
7. **Unpriced activities.** Most games/escape rooms have no Google price; a small curated
   price table for common chains would make budgets checkable.
