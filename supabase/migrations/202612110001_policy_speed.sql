-- Database check fixes (Dec 11). Same rules, faster at scale; nothing about who can see what changes.
-- 1. Row-level policies call auth.uid() once per query instead of once per row.
alter policy own_plans on public.plans
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy own_profile on public.profiles
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
alter policy own_shares on public.shares
  using ((select auth.uid()) = user_id) with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.plans where plans.id = plan_id and plans.user_id = (select auth.uid()))
  );
alter policy own_feedback on public.feedback
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
alter policy own_entitlement on public.entitlements
  using ((select auth.uid()) = user_id);
-- 2. Index foreign keys, so deleting a plan or an account doesn't scan whole tables.
create index if not exists shares_plan on public.shares (plan_id);
create index if not exists events_user on public.events (user_id);
create index if not exists signals_user on public.signals (user_id);
-- Kept public on purpose (flagged by the linter, reviewed Dec 11):
--   read_shared_plan(token): share links; needs the unguessable token, returns only that snapshot.
--   crowd_tallies(), poll_tallies(): read-only counts the app shows everyone; crowd needs 5+ people per key.
--   delete_own_account(): signed-in users only; App Store requires in-app account deletion.
