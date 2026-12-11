# Whimway

**From “what should we do?” to “we’re going” in under a minute.**

Whimway is an AI experience companion for spontaneous local dates and hangouts, launching
in the Greater Toronto Area (Toronto, Vaughan, Richmond Hill, Markham). You describe the
night you want; Whimway turns it into a real, followable plan of 2–4 verified places with
times, travel, costs and opening-hours checks, then lets you reshape it in plain words.

```
mobile/   iOS + Android app (Expo SDK 58, React Native, Expo Router, TypeScript)
app/      Next.js 16: secure API (/api/*) + web app + no-install share pages (/p, /s)
lib/      Shared, pure domain logic used by BOTH server and app
supabase/ Postgres migrations with row-level security
```

## Browse everything (one command)

```sh
npm run preview
```

Then open **http://localhost:8090** — the full app in your browser (onboarding, planning, Magic Edit, polls, saved, sharing). The web app and share links run on http://localhost:3000. In **GitHub Codespaces** (Code → Codespaces → Create codespace) this starts automatically and opens the app port. Everything runs in labelled demo mode with raised fair-use limits; reset the app via You → Delete data on this device.

**Live in Codespaces.** Add `GOOGLE_MAPS_SERVER_KEY` (and `ANTHROPIC_API_KEY` for Claude planning) under GitHub → Settings → Codespaces → Secrets, give them access to this repository, then create the codespace. The preview then starts **live**: real places, Claude planning, accounts on. Ports stay private, so only you, signed in to GitHub, can open the link, on your computer or your phone. Daily caps stay on (40 plans per person per day; change with `DAILY_GUEST_GENERATIONS`).

## Quick start (no credentials needed)

```sh
npm ci
```

```sh
WHIMWAY_DEMO_MODE=true NEXT_PUBLIC_WHIMWAY_DEMO_MODE=true npm run dev
```

```sh
cd mobile && npm ci && npx expo start
```

Open the app with Expo Go on a phone on the same Wi‑Fi (details in [mobile/README.md](mobile/README.md)).
Demo mode uses a labelled catalogue of ~50 real, well-known GTA venues with **estimated**
hours, prices and travel times. It is disabled in production builds.

Node 24 / npm 11 were used for the web app; Expo resolves its own SDK-pinned versions.

## Status: what works, what’s simulated, what needs keys

| Area | Status |
| --- | --- |
| Natural-language understanding (who, when, budget total vs per person, transport, area, vibe, indoors) | **Working**, deterministic, on device and server; 20+ unit tests |
| Onboarding → prompt → plan → Magic Edit → save → share → feedback (app) | **Working in demo mode**; verified end to end in mobile Chromium via the Expo web build with zero errors. **Not yet run on physical iOS/Android devices** |
| Real venues, hours, photos, routes (Google Places API (New) + Routes API) | **Working with a live key** (checked against Google on 2026-11-22). Key is a network secret sending `X-Goog-Api-Key`; set `GOOGLE_MAPS_SERVER_KEY=proxy-injected`. Without an OpenAI key the built-in planner picks stops from the live places |
| AI planner (picks stops from the real places found, writes titles and reasons; hours, travel and cost still checked by code) | **Claude** (`ANTHROPIC_API_KEY`, default Haiku 5.5) or **OpenAI** (`WHIMWAY_OPENAI_KEY` + model): implemented and tested with simulated API responses, awaiting a key. Without one, the built-in planner picks stops |
| Deterministic validation (hours, DST, budgets, locks, travel buffers, area) | **Working**; the AI can only choose provider place IDs |
| Magic Edit (structured: keep/replace/remove/add specific stops) | **Working**; preview shown before applying; undo |
| Polls, Plan Pulse, stop 👍/👎, post-outing feedback → personal taste + community ranking | **Working**; in-memory in dev, durable with Supabase |
| Sign-in in onboarding ("I already have an account", "Save your profile?") and Settings; restore profile, people and saved plans on a new device | **Implemented, awaiting Supabase project**; all four sign-in paths tested end to end against a simulated Supabase |
| Accounts (email code), cloud save, short revocable share links, taste sync | **Implemented, awaiting Supabase project**; SQL + RLS verified on real PostgreSQL (80 assertions across all migrations, including sponsored campaigns) |
| Account-free share links (`/p#…`), recipient can copy the plan | **Working**; E2E-tested; private details never in the link |
| Analytics events + metrics queries (`docs/metrics.sql`) | **Working** (stored once Supabase is configured; console logs otherwise) |
| Native maps | iOS Apple Maps (no key). Android needs a Maps SDK key in a dev build. Web shows a route sketch |
| Favourites + “Plan around this place” (anchored plans) | **Working**; tested end to end |
| Open a shared plan inside the app (paste link or `whimway://import?link=…`) | **Working**; the web share page offers “Open in the Whimway app” |
| Near me (device location, rounded to ~100 m, GTA-only) | **Working** in the browser preview; native permission prompts untested on devices |
| Crash screen + scrubbed crash reports (`/api/errors` → server logs) | **Working** |
| Brand icon, adaptive icon, splash, favicon; `app.config.ts`; `eas.json` | **Done**; store builds need your Expo/Apple/Google accounts |
| Guided planning: who, when, food (with cuisine photos and nearby picks), something to do, travel, mood/budget/notes; typed ideas ask only what is missing | **Working**; tested on demo data and live Google data |
| Plan options: up to three timetables per request, "None of these?" refine by tap or description | **Working** |
| Itinerary editing: reorder, 15 min more/less, remove, add a stop, Magic Edit, undo | **Working**; the server reschedules hours, travel and cost |
| Discover: search and browse real places by category, area and time; sort; plan around any place | **Working**; tested on live Google data |
| Home: a live "today" card (the stop you're at, what's next, a progress bar, directions), your people, Upcoming and Recently created plans as photo cards | **Working**; tested in the app journey; the timing logic (`lib/today.ts`) has unit tests |
| Your people: a private list of who you go out with and what they enjoy; tap someone to plan with them (skips "who", their favourites first) | **Working**; kept on the device and in the synced profile (up to 30). Nobody is contacted |
| Profile: avatar, stats, persona, Edit profile, Plans / Places / People tabs; Settings screen for account, privacy and fine-tuning | **Working** |
| Sponsored placements (the business model): campaigns, labelled slots, view/tap counts, admin API, dashboard | **Working**; nothing is shown until you create a campaign. See `docs/sponsored.md`. No self-serve portal or billing yet |
| Whimway Plus (optional): limits, paywall, Plus-only features | **Off by default** (`WHIMWAY_PLUS_ENABLED`). The app is free. When on, limits and the entitlement are enforced on the server; purchases are a demo until the stores are connected |
| Google cost control | Bounded server cache for Places and Routes; per-person and daily budgets for place lists |
| Billing webhook (`/api/webhooks/billing`, RevenueCat format) | **Implemented and tested with simulated events**; needs your store and RevenueCat accounts (see `docs/monetization.md`) |
| Booking options per stop (table search, tickets, website, directions, ride) | **Working** as tracked hand-off links; no partner agreements, nothing is reserved |
| Community ratings on stops | **Working**; shown only once 5+ people have reacted to a venue |
| Your history ("Your nights"), pace and alcohol-free preferences | **Working** |
| Metrics dashboard at `/admin` with recorded daily history | **Working** on a single server (file-backed event log); set `ADMIN_KEY` in production. On serverless hosts use Supabase + `docs/metrics.sql` |
| Real payments, in-app reservations, social feed, push notifications | **Not built** (see `docs/monetization.md` and roadmap) |

## What is implemented

**The experience companion (new in this phase)**

- **Native app** (`mobile/`): personality-style onboarding (every step skippable), the “What should we do?” composer with live “here’s what I heard” chips you can tap to adjust, staged generation, premium plan view (hero summary, route map, timeline of stop cards with hours confidence, price, reasoning, directions and website links), Magic Edit sheet with live preview and undo, save, native share, “start” navigation, Saved (upcoming / been there / plan again), a home screen built around today's plan and your people, and an Instagram-style profile (Plans / Places / People) with a separate Settings screen (taste, account, privacy, deletion).
- **Intent interpreter** (`lib/intent.ts`): turns “Saturday night with my girlfriend, $100 total, romantic but adventurous, don’t want to drive too far” into constraints (partner · 2 people · Sat 6:30 PM · $100 total = $50/person · driving within 8 km · romantic + adventurous). Instant, free, testable; the LLM still reads the full prompt for venue choice.
- **Magic Edit** (`lib/magic-edit.ts` + `Planner.magicEdit`): “make it cheaper”, “replace dinner with something adventurous”, “keep the first two stops, change the last”, “reduce walking”, “it’s raining — indoors”, “add dessert”, “make it shorter”. Kept stops are temporarily locked so they survive verbatim; user locks are never touched; replaced venues are excluded; a no-op is explained instead of faked.
- **Community feedback loop**: one-tap “this or that” polls on the home screen, **Plan Pulse** (“Does this feel like you?” 👍/👎 with reasons that each offer a one-tap fix), per-stop “Into it / Not for us”, and post-outing “Did you go? How was it?”. Every answer updates the user’s own taste immediately and adds an anonymous vote to **community signals** that re-rank everyone’s recommendations: sentiment counts only once 5+ distinct people weigh in, is smoothed toward neutral, nudges ranking by at most ±0.3, and a venue with strong, well-attested dislike (≤ −0.5) is excluded from new plans.
- **Personalization**: taste profile (companions, vibes, interests, budget, transport, home area, needs) plus a bounded category-affinity map learned from polls and feedback; disliked places are skipped.
- **Planner upgrades**: transit mode; indoor-only filter; shortlist ranked by quality + vibe fit + taste + community sentiment − over-budget penalty; venues closed for the whole outing are filtered before AI selection; the repair retry never re-offers the venue that just failed validation; per-operation detail caching.
- **Sharing**: account-free links carry a redacted plan in the URL fragment (never sent to servers); signed-in users get short revocable links. Recipients open them on the web without installing and can copy the plan.
- **Analytics**: allow-listed anonymous events (onboarding, plan requested/generated/failed, time-to-plan, saves, shares, share opens, navigation/booking taps, edits, polls, pulse, reactions, feedback) and server cost telemetry per plan (Google/OpenAI attempts and tokens). See `docs/metrics.sql`.
- **Security**: native clients authenticate with a Supabase bearer token (RLS still enforces ownership) and are recognised by an `X-Whimway-Client` header that browsers cannot send cross-site without a preflight this API never approves. Upgraded Next.js to 16.4.6 (critical advisory in 16.4.0).

**Preserved from the original web app** — worldwide area search, Explore, the web create flow and itinerary editor, device persistence, magic-link web auth, fair-use limits, provider cost ceilings, and all original tests.

A hard budget excludes paid activities with unknown prices. Published ranges and browsing estimates are **not quotes** and omit taxes, tips, optional purchases, fuel, parking and tolls. Confirm prices and admission with venues.

## Turning on live data in a Claude cloud session

This repository has a **whimway** cloud environment that allows Google Places, Routes and Maps and the OpenAI API. To use real places and AI there:

1. **OpenAI:** in the environment’s settings → network secrets, set the `api.openai.com` secret to a valid API key (starts with `sk-`). Add the variable `WHIMWAY_OPENAI_MODEL` (a Structured Outputs–capable model on your account) and `WHIMWAY_OPENAI_KEY=proxy-injected` (the proxy replaces the placeholder with the real key).
2. **Google:** add network secrets for `places.googleapis.com`, `routes.googleapis.com` and `maps.googleapis.com`, each sending your server key in the **`X-Goog-Api-Key`** header (no prefix). Add the variable `GOOGLE_MAPS_SERVER_KEY=proxy-injected`.
3. Restart the session and run `npm run preview`. The app switches from demo to live automatically (`/api/status` reports `places: true, ai: true`).

Outside Claude (your laptop, Vercel) put the real values in `.env.local` / project settings instead, as below.

## Provider configuration

See [docs/providers.md](docs/providers.md) for exact steps, API restrictions, networking and credential handling. All privileged calls run in server route handlers.

| Variable                                             | Purpose                                                                                                                     |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`                    | Browser-restricted Maps JavaScript key                                                                                      |
| `NEXT_PUBLIC_GOOGLE_MAP_ID`                          | Optional own cloud map ID; documented Google development map ID is the fallback                                             |
| `GOOGLE_MAPS_SERVER_KEY`                             | Server key for Places API (New), Routes API and Geocoding API                                                               |
| `GOOGLE_MAPS_STATIC_KEY`                             | Optional server key for real map images in the browser build (Maps Static API reads the key only from the URL, so a proxy-injected header cannot be used) |
| `ANTHROPIC_API_KEY`                                  | Claude API key for the AI planner (used first when set). In a Claude cloud environment it must be an environment variable: network secrets are never added to requests to Anthropic |
| `WHIMWAY_CLAUDE_MODEL`                               | Claude model for planning; default `claude-haiku-5-5` (cheapest). E.g. `claude-sonnet-5-5` or `claude-opus-5-5` for richer copy |
| `WHIMWAY_OPENAI_KEY`                                 | OpenAI credential with a cloud-compatible variable name                                                                     |
| `OPENAI_API_KEY`                                     | Alternative for conventional local/Vercel configuration; `OPENAI_` target names are reserved in Codex cloud secret bindings |
| `WHIMWAY_OPENAI_MODEL` / `OPENAI_MODEL`              | Structured Outputs capable model available to your account; deliberately not hardcoded                                      |
| `NEXT_PUBLIC_SUPABASE_URL`                           | Optional Supabase project URL                                                                                               |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`               | Optional public Supabase key, protected by database RLS                                                                     |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Production distributed usage protection                                                                                     |
| `APP_ORIGIN`                                         | Recommended canonical deployed origin for mutation checks                                                                   |
| `SUPABASE_SECRET_KEY`                                | Server-only secret (service-role) key; used only for sponsored campaigns. Never in the app                                 |
| `ADMIN_KEY`                                          | Long random secret for `/admin` and the campaign API (sent in the `x-admin-key` header)                                    |
| `WHIMWAY_PLUS_ENABLED`                               | `true` turns on Plus limits and the paywall. Default off: the app is free and ad-supported                                 |
| `WHIMWAY_PROVIDER_CACHE`                             | `off` disables the Google response cache (default on)                                                                       |
| `HOURLY_BROWSE_LIMIT`, `GLOBAL_DAILY_BROWSE_LIMIT`   | Place-list budgets per person per hour (120) and site-wide per day (2000)                                                   |
| `HOURLY_PHOTO_LIMIT`                                 | Venue photo loads per network per hour (600); each is a paid Google Places Photo call                                    |
| `WHIMWAY_DEMO_MODE`                                  | `true` allows demo data outside production (`npm run preview` sets it)                                                      |

The only service-role key is `SUPABASE_SECRET_KEY`, read by the server for sponsored campaigns; it is never sent to the app. Public keys and map ID are build-time Next.js variables: rebuild after changing them. Provider secrets and the model are runtime server variables. Inspect names/presence only; do not dump credentials.

## Supabase

**Whimway's project:** `Whimway` (`studvwvuoqdsevlhwofw`, Canada Central), created with all nine migrations applied. URL `https://studvwvuoqdsevlhwofw.supabase.co`; the publishable key is set for store builds in `mobile/eas.json` and for cloud sessions on the `whimway` environment (`NEXT_PUBLIC_SUPABASE_*`, `EXPO_PUBLIC_SUPABASE_*`). Publishable keys are designed to be public; row-level security protects the data. `SUPABASE_SECRET_KEY` (only needed for sponsored campaigns) is not set.

To set up another project from scratch:

Apply **all nine** migrations in order in a **new** Supabase project (SQL Editor, or `supabase db push` with the CLI):

1. `202610130001_whimway.sql` — plans, profiles, shares, RLS, share RPC, self-deletion
2. `202611110001_experience.sql` — analytics events (`track_event`), feedback, larger profile size
3. `202611120001_community_signals.sql` — community signals and polls (write-only RPCs, k-anonymous aggregates)
4. `202611130001_plus_events.sql` — paywall funnel events
5. `202611140001_entitlements.sql` — Plus entitlements, monthly plan usage, billing webhook secret
6. `202611150001_edit_usage.sql` — Magic Edit counters per plan
7. `202611160001_option_events.sql` — plan-option analytics events
8. `202611170001_sponsored.sql` — sponsored campaigns and view/tap counts (service role only; see `docs/sponsored.md`)
9. `202611220001_auth_events.sql` — sign-in analytics events

**App sign-in (email code).** Accounts are optional. The app offers them in three places: "I already have an account" on the first onboarding screen (restores the profile, people and saved plans, then skips the questions), "Save your profile?" after the onboarding reveal, and Settings. Signing in combines the device and account (`mergeProfiles` in `lib/profile.ts`: a fresh device takes the account's profile; otherwise the device's choices win and favourites, people, skipped places and poll answers are combined), downloads saved plans the device lacks and uploads saved plans the account lacks. Signing out keeps everything on the device. To switch it on:

- Set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for the app build (and the matching server variables for the API).
- In Authentication → Email Templates, edit **Magic Link** (and **Confirm signup**) so the email shows the code: `Your Whimway code is {{ .Token }}`. Without this, people get a link instead of the 6-digit code the app asks for.
- Configure SMTP; Supabase's built-in mailer is heavily rate-limited.

Without the two app variables, the app hides every sign-in option and keeps everything on the device. It creates owned plans/profiles/shares, RLS policies, a token-addressed read-only share RPC, and a self-account deletion RPC. Review SQL and test it against your project before deployment.

Enable email OTP/magic-link auth, configure your site URL, add your `/auth/callback` redirect URL, and configure SMTP for real users. Private table access uses the authenticated cookie session and database RLS. Anonymous users cannot write database rows or list public shares. Anyone possessing a share token can read that snapshot until revoked.

Share links require signing in and cloud-saving a live plan. They do not expose prompts, dietary/accessibility requirements, excluded places or personal route anchors. The map centre is derived from public stops, but **stop IDs, outing title, date, visit times, budget and group size remain public**. The UI explains this before copying the link. Cloud plan deletion revokes associated shares. Public copies remain independent of later private edits.

## Tests and production

```sh
npm run typecheck
npm run lint
npm test            # 164 unit/integration tests
(cd mobile && npx tsc --noEmit && npx expo lint)
npm run test:e2e    # Playwright journeys on the web app
npm run test:db     # 80 PostgreSQL authorization checks in a disposable Docker container
TEST_DATABASE_ADMIN_URL=postgres://postgres@localhost/postgres npm run test:db   # same, on any Postgres you have
# App click-throughs against a running `npm run preview`:
(cd mobile && node scripts/web-journey.mjs)              # onboarding → plan → Magic Edit → share → profile
(cd mobile && node scripts/guide-journey.cjs shots)       # guided planner → options → timetable → edits
(cd mobile && node scripts/discover-journey.cjs shots)    # Discover → search → place → plan around it
# Sign-in journeys need an accounts-on build; see the header of mobile/scripts/auth-journey.cjs
(cd mobile && node scripts/auth-journey.cjs)              # new account, wrong code, sync, sign out, restore on a new device
npm run build
npm start
```

Playwright starts a development server with fixture mode. It uses `/usr/bin/chromium` when present, otherwise an installed Playwright browser. Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` for a custom browser or run `npx playwright install --with-deps chromium` on a machine where installation is supported. Stop an existing non-fixture server before running E2E tests.

Tests cover geography, timezones/DST, costs, hours, locks, replacement constraints, scheduling, route failures, structured output rejection, provider normalization, save/share privacy and ownership endpoints. Browser journeys cover Toronto, Shibuya, sparse results, editing/remix, reloads, guest shared-plan duplication, responsive overflow and missing-service states. Hosted Supabase persistence/auth and provider responses are mocked where credentials are absent. Separately, test:db executes the actual migration and 30 owner/other-user/anonymous access checks in isolated PostgreSQL with simulated auth roles; it does not establish hosted authentication readiness.

Production deployment is compatible with Vercel. Import this repository, choose the Next.js preset, set the variables above, apply SQL and rebuild. Expensive endpoints require Redis in production. Configure Google/OpenAI provider quotas and spending alerts as an independent backstop. Do not publish fixtures, legal drafts or unreviewed credentials to a public launch. No public deployment, hosted database migration, provider account, billing setup or cloud publication was performed. A local disposable database was used for authorization testing.

## Architecture

- `lib/intent.ts`, `lib/areas.ts`: natural-language interpretation and GTA planning areas.
- `lib/magic-edit.ts`: structured edit interpretation (shared with the app for previews).
- `lib/profile.ts`, `lib/polls.ts`, `lib/crowd.ts`: taste profile, polls, community sentiment maths.
- `lib/server/signals.ts`: community signal store (Supabase or in-memory for development).
- `lib/share-link.ts`: account-free redacted share links.
- `lib/providers/gta-demo.ts`: labelled GTA demo catalogue and heuristic selector (dev only).
- `mobile/`: the native app (see its README).
- `lib/schema.ts`: Zod contracts for requests, places, estimates, legs, plans and mutations.
- `lib/providers/`: replaceable Google, OpenAI and explicit fixture adapters.
- `lib/planner.ts`, `geo.ts`, `time.ts`: deterministic selection safeguards, optimization, scheduling and estimates.
- `lib/server/`: Supabase cookie sessions, usage limits and mutation security.
- `app/api/[...path]/route.ts`: validated application endpoints; no secret in browser code.
- `lib/storage.ts`: permissible plan references, device persistence and public-copy redaction.
- `components/`: discovery, create, synchronized maps/timeline, saved collection and preferences.
- `supabase/migrations/`: owned data and read-only sharing policies.

## Remaining verification and limits

0. **This phase:** run the app on physical iPhone and Android devices (only the Expo web build was exercised here); add an Android Maps key; apply the three migrations to a hosted Supabase project and verify email-code sign-in; connect Google + OpenAI keys and judge real Toronto plans (demo plans are only as good as the heuristic stand-in). Community signals in development are in-memory and per-process.

1. Configure credentials and billing, then exercise a full real Toronto and Shibuya outing, maps, photos, routes, replacements and AI repairs. Official provider policy pages were initially blocked by cloud network settings; review current terms before launch, especially the Places API regional/EEA rules.
2. Run the SQL and verify RLS with two actual users plus an anonymous session. Test magic-link delivery, cookie refresh, share revocation and account deletion. The migration passes local PostgreSQL ownership checks; hosted sessions and email delivery still need verification.
3. Timezones use offline `tz-lookup`. Currency is inferred for common countries, defaults to USD for unsupported country codes and can be explicitly adjusted. Verify border/island selections and currency before travel.
4. Future holiday hours, admission/reservations, dietary compliance, accessibility, driving traffic and unknown prices remain uncertain and are labelled. Provider failure stops an edit/generation instead of inventing routes or venues. Reopening unavailable places can return a partial plan or a recovery error.
5. Mobile checks ran in Chromium at representative widths; real iOS/Android devices, screen-reader review and legal review remain outstanding. Automated WCAG accessibility checks pass, including contrast on the tested pages. Replace or supplement editorial artwork with properly licensed photography if required before public release.
6. Preferences sync through Profile when saved to an account. A deliberately skipped place saves on the current device; use Profile Save to sync that choice. Usage telemetry includes server event names/timestamps, provider-attempt counts and AI input/output token counts; no returning-user analytics or advertising tracking is installed.

## Roadmap (shortest path to learning)

1. **Credentials + real devices (week 1).** Google + OpenAI keys, hosted Supabase, TestFlight / internal Android track. Run 20 real Toronto plans and fix what’s wrong before inviting anyone.
2. **Closed beta (weeks 2–4), 30–50 couples and friend groups in the GTA.** Watch `docs/metrics.sql` §2–4: time to first plan, saved/shared rate, *“Did you go?”*, repeat planning within 7 days. Read Plan Pulse reasons (§7) weekly; they say exactly what to fix.
3. **Only then:** push reminders before saved plans, weather-aware Magic Edit suggestions, “plan again with fresh places”, and booking/referral links where partners allow. Payments and premium tiers wait until repeat use is proven.

Not building yet, by design: social feed, ticketing, flights/hotels, payments, background agents, a separate ML model. Community signals + taste affinity are deliberately simple and explainable until there is real data to justify more.
