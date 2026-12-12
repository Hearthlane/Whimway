# Launch checklist

Whimway launches free, with no in-app purchases (Plus stays off). This list is what is
already done and what still needs an account in your name. Last updated December 12, 2026.

## Already done

- **Server:** the API runs as the Supabase Edge Function `api` (project `studvwvuoqdsevlhwofw`),
  with Claude planning and Google Places switched on. `GET /functions/v1/api/status` shows
  `places`, `ai` and `cloud` as `true`.
- **Database:** every migration in `supabase/migrations/` is applied, including the policy and
  index speed fixes (`202612110001_policy_speed.sql`).
- **Website:** the Cloudflare Worker `whimway` (`mobile/wrangler.jsonc`) builds and deploys from
  `main` by itself. It serves the web app, share links, `/privacy` and `/terms`.
- **iPhone app:** privacy manifest, location permission text, account deletion in Settings,
  and a store listing in `docs/store-listing.md`.

## Still needs you

1. **Website address.** Open the Whimway Worker in your Cloudflare dashboard and copy its
   address (`whimway.<your-account>.workers.dev`, or your own domain). Put it in
   `mobile/eas.json` as `EXPO_PUBLIC_SHARE_ORIGIN` for both `preview` and `production`, and in the
   API's `APP_ORIGIN` secret. A production build stops with an error until this is set.
2. **Privacy policy and terms.** Give the name and contact email to show, then regenerate the
   pages. Both stores need final versions.
3. **Sign-in email.** In Supabase, Authentication → Email Templates → Magic Link, make sure the
   email includes `{{ .Token }}` so people get a code to type. If your project uses codes
   longer than 6 digits, set `EXPO_PUBLIC_OTP_LENGTH` in `mobile/eas.json` to match.
4. **Automatic server updates (optional).** Add the repository secret `SUPABASE_ACCESS_TOKEN`
   (Supabase → Account → Access Tokens) so the "Deploy API to Supabase" action works. Until
   then, server updates are deployed by hand.
5. **Apple Developer account.** US$99 a year, and Apple only enrolls adults. Then change
   `app.whimway` in `mobile/app.config.ts` to a bundle identifier you own, if Apple refuses it.
6. **Expo account (free).** Then build and test:
   `cd mobile && npx eas-cli@latest build --profile production --platform ios`, and install
   it through TestFlight.
7. **Check on a real iPhone:** sign in with an email code, "Near me", maps, the share sheet,
   the keyboard on the composer, and making about ten plans for outings you'd really go on.
8. **Submit for review** in App Store Connect with `docs/store-listing.md` and new screenshots.
   Accepting Apple's agreements and pressing Submit are yours to do.

## Worth deciding before review

- **Daily plan limit for guests.** People who aren't signed in can make 3 plans a day
  (`DAILY_GUEST_GENERATIONS`), and signed-in people 12. An App Store reviewer who tries more
  than 3 without signing in will see "You've planned a lot today". Raising it costs a little
  more Claude and Google credit per person.
- **Whole-site daily ceilings.** `GLOBAL_DAILY_PROVIDER_LIMIT` (300 plans) and
  `GLOBAL_DAILY_PROVIDER_REQUEST_LIMIT` (1000 place lookups) cap your daily spend.
