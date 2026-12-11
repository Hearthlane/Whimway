# Blocked: needs the owner

1. **Claude planner not exercised live.** `ANTHROPIC_API_KEY` is saved on the cloud
   environment but was not loaded into this container (saved variables reach only new
   sessions), and Anthropic keys cannot be added as proxy-injected network secrets. Every
   live plan in this pass came from the built-in planner. To do: start a new session on the
   `whimway` environment and run the Claude trial (plan quality, latency, tokens, cost per
   plan). Code to watch: `lib/providers/claude.ts`. Note: in these containers
   `ANTHROPIC_BASE_URL` points at Claude Code's own endpoint and the SDK reads it, so start
   the API with `env -u ANTHROPIC_BASE_URL ...` there.
2. **Sign-in, cloud saving and sharing through Supabase not exercised.** The Supabase host is
   allowed but the egress proxy could not connect to it from this container (HTTP 502,
   connect_unreachable). Email-code sign-in, cloud plans, account deletion and token share
   links need a check from a normal network. (The account-free share link in the URL
   fragment works and was tested.)
3. **Native iOS/Android not run.** Only the Expo web build was exercised. A device or
   simulator pass is still needed (gestures, haptics, notifications, maps on device).
4. **Production deploy and migrations** were out of scope by rule. The pending migration
   `supabase/migrations/202611260001_rate_limits.sql` must be applied before the Supabase
   Edge Function deploy (`docs/deploy-cloudflare-supabase.md`).
