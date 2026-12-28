-- Product analytics: funnel + attribution events (no PII).
-- Run in Supabase SQL Editor (once). Query from the SQL Editor; no SELECT policy.

create table if not exists public.product_events (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  event text not null,
  anon_id text,
  user_id uuid references auth.users (id) on delete set null,
  path text,
  referrer text,
  utm jsonb,
  props jsonb not null default '{}'::jsonb,
  locale text,
  ip_hash text
);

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
      'pwa_installed'
    ]::text[])
  );

create index if not exists product_events_event_created_idx
  on public.product_events (event, created_at desc);

create index if not exists product_events_user_created_idx
  on public.product_events (user_id, created_at desc);

alter table public.product_events enable row level security;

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
      'pwa_installed'
    ]::text[])
    and (user_id is null or user_id = auth.uid())
  );
