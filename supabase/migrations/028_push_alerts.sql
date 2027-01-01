-- Web Push for peak / ready bottles. No weekly email.
-- Run in Supabase SQL Editor (once). Idempotent.
-- The three barcode_* names stay in the check: old rows may already use them.
-- The app no longer sends those events.

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  locale text not null default 'en',
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create index if not exists push_subscriptions_user_idx
  on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

grant select, insert, update, delete on table public.push_subscriptions to authenticated;

drop policy if exists "push_subscriptions_select_own" on public.push_subscriptions;
create policy "push_subscriptions_select_own"
  on public.push_subscriptions for select
  using (auth.uid() = user_id);

drop policy if exists "push_subscriptions_insert_own" on public.push_subscriptions;
create policy "push_subscriptions_insert_own"
  on public.push_subscriptions for insert
  with check (auth.uid() = user_id);

drop policy if exists "push_subscriptions_update_own" on public.push_subscriptions;
create policy "push_subscriptions_update_own"
  on public.push_subscriptions for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "push_subscriptions_delete_own" on public.push_subscriptions;
create policy "push_subscriptions_delete_own"
  on public.push_subscriptions for delete
  using (auth.uid() = user_id);

alter table public.profiles
  add column if not exists locale text;

alter table public.profiles
  drop constraint if exists profiles_locale_check;
alter table public.profiles
  add constraint profiles_locale_check
  check (locale is null or locale in ('es', 'en'));

-- Remembers which peak bottles were already announced, so the daily job
-- does not repeat the same alert. No client policies: service role only.
create table if not exists public.push_alert_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  peak_ids jsonb not null default '[]'::jsonb,
  last_peak_at timestamptz,
  last_ready_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.push_alert_state enable row level security;

revoke all on table public.push_alert_state from anon, authenticated;
grant select, insert, update, delete on table public.push_alert_state to service_role;

alter table public.product_events
  drop constraint if exists product_events_event_allowlist;
alter table public.product_events
  add constraint product_events_event_allowlist check (
    event = any (array[
      'landing_view',
      'cta_clicked',
      'signup_started',
      'signup_completed',
      'login_completed',
      'try_opened',
      'try_scan_started',
      'try_scan_succeeded',
      'try_story_succeeded',
      'try_cta_signup_clicked',
      'scan_started',
      'scan_succeeded',
      'scan_failed',
      'barcode_scanned',
      'barcode_found',
      'barcode_not_found',
      'story_generated',
      'wine_added',
      'share_clicked',
      'share_card_created',
      'invite_link_copied',
      'public_cellar_viewed',
      'install_prompt_shown',
      'pwa_installed',
      'push_enabled',
      'push_disabled'
    ]::text[])
  );

drop policy if exists "product_events_insert" on public.product_events;
create policy "product_events_insert"
  on public.product_events for insert
  to anon, authenticated
  with check (
    event = any (array[
      'landing_view',
      'cta_clicked',
      'signup_started',
      'signup_completed',
      'login_completed',
      'try_opened',
      'try_scan_started',
      'try_scan_succeeded',
      'try_story_succeeded',
      'try_cta_signup_clicked',
      'scan_started',
      'scan_succeeded',
      'scan_failed',
      'barcode_scanned',
      'barcode_found',
      'barcode_not_found',
      'story_generated',
      'wine_added',
      'share_clicked',
      'share_card_created',
      'invite_link_copied',
      'public_cellar_viewed',
      'install_prompt_shown',
      'pwa_installed',
      'push_enabled',
      'push_disabled'
    ]::text[])
    and (user_id is null or user_id = auth.uid())
  );
