-- Invite-only club: personal codes + master codes.
-- Run in Supabase SQL Editor (once).

-- ── Profile flag ───────────────────────────────────────────────────────────

alter table public.profiles
  add column if not exists invited_at timestamptz;

-- Grandfather everyone who already has a cava
update public.profiles
set invited_at = coalesce(created_at, now())
where invited_at is null;

-- ── Tables ─────────────────────────────────────────────────────────────────

create table if not exists public.invite_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  owner_user_id uuid references auth.users (id) on delete set null,
  max_uses integer not null default 3 check (max_uses >= 0),
  uses_count integer not null default 0 check (uses_count >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint invite_codes_code_format check (code ~ '^[A-Z0-9]{4,12}$')
);

create unique index if not exists invite_codes_code_uidx
  on public.invite_codes (code);

create index if not exists invite_codes_owner_idx
  on public.invite_codes (owner_user_id);

create table if not exists public.invite_redemptions (
  id uuid primary key default gen_random_uuid(),
  code_id uuid not null references public.invite_codes (id) on delete cascade,
  redeemed_by uuid not null references auth.users (id) on delete cascade,
  redeemed_at timestamptz not null default now(),
  constraint invite_redemptions_one_per_user unique (redeemed_by)
);

create index if not exists invite_redemptions_code_idx
  on public.invite_redemptions (code_id);

alter table public.invite_codes enable row level security;
alter table public.invite_redemptions enable row level security;

-- Owners can read their own codes (remaining seats)
drop policy if exists "invite_codes_select_own" on public.invite_codes;
create policy "invite_codes_select_own"
  on public.invite_codes for select
  using (auth.uid() = owner_user_id);

drop policy if exists "invite_redemptions_select_own" on public.invite_redemptions;
create policy "invite_redemptions_select_own"
  on public.invite_redemptions for select
  using (auth.uid() = redeemed_by);

-- ── Helpers ────────────────────────────────────────────────────────────────

create or replace function public.normalize_invite_code(p_code text)
returns text
language sql
immutable
as $$
  select upper(regexp_replace(coalesce(p_code, ''), '[^a-zA-Z0-9]', '', 'g'));
$$;

create or replace function public.generate_invite_code()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  candidate text;
  i int;
  j int;
begin
  for i in 1..40 loop
    candidate := '';
    for j in 1..6 loop
      candidate := candidate || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    if not exists (select 1 from public.invite_codes where code = candidate) then
      return candidate;
    end if;
  end loop;
  raise exception 'could not generate unique invite code';
end;
$$;

-- Public validate (no consume) — for registro before signup
create or replace function public.validate_invite_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_norm text := public.normalize_invite_code(p_code);
  v_row public.invite_codes%rowtype;
begin
  if v_norm is null or length(v_norm) < 4 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  select * into v_row
  from public.invite_codes
  where code = v_norm and active = true;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  if v_row.uses_count >= v_row.max_uses then
    return jsonb_build_object('ok', false, 'error', 'exhausted');
  end if;
  return jsonb_build_object(
    'ok', true,
    'remaining', greatest(v_row.max_uses - v_row.uses_count, 0)
  );
end;
$$;

grant execute on function public.validate_invite_code(text) to anon, authenticated;

-- Redeem after auth
create or replace function public.redeem_invite_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_norm text := public.normalize_invite_code(p_code);
  v_row public.invite_codes%rowtype;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;

  if exists (
    select 1 from public.profiles p where p.id = v_uid and p.invited_at is not null
  ) then
    return jsonb_build_object('ok', true, 'already', true);
  end if;

  if v_norm is null or length(v_norm) < 4 then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;

  select * into v_row
  from public.invite_codes
  where code = v_norm and active = true
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;

  if v_row.uses_count >= v_row.max_uses then
    return jsonb_build_object('ok', false, 'error', 'exhausted');
  end if;

  update public.invite_codes
  set uses_count = uses_count + 1
  where id = v_row.id;

  insert into public.invite_redemptions (code_id, redeemed_by)
  values (v_row.id, v_uid)
  on conflict (redeemed_by) do nothing;

  update public.profiles
  set invited_at = now()
  where id = v_uid;

  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.redeem_invite_code(text) to authenticated;

-- Personal code (3 seats) once the member is invited
create or replace function public.ensure_my_invite_code()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_existing public.invite_codes%rowtype;
  v_code text;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;

  if not exists (
    select 1 from public.profiles p where p.id = v_uid and p.invited_at is not null
  ) then
    return jsonb_build_object('ok', false, 'error', 'not_invited');
  end if;

  select * into v_existing
  from public.invite_codes
  where owner_user_id = v_uid
  order by created_at asc
  limit 1;

  if found then
    return jsonb_build_object(
      'ok', true,
      'code', v_existing.code,
      'maxUses', v_existing.max_uses,
      'usesCount', v_existing.uses_count,
      'remaining', greatest(v_existing.max_uses - v_existing.uses_count, 0)
    );
  end if;

  v_code := public.generate_invite_code();
  insert into public.invite_codes (code, owner_user_id, max_uses, uses_count, active)
  values (v_code, v_uid, 3, 0, true)
  returning * into v_existing;

  return jsonb_build_object(
    'ok', true,
    'code', v_existing.code,
    'maxUses', v_existing.max_uses,
    'usesCount', v_existing.uses_count,
    'remaining', v_existing.max_uses
  );
end;
$$;

grant execute on function public.ensure_my_invite_code() to authenticated;

-- Am I invited?
create or replace function public.my_invite_status()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_invited_at timestamptz;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_authenticated');
  end if;
  select invited_at into v_invited_at from public.profiles where id = v_uid;
  return jsonb_build_object(
    'ok', true,
    'invited', v_invited_at is not null,
    'invitedAt', v_invited_at
  );
end;
$$;

grant execute on function public.my_invite_status() to authenticated;

-- Master / founder codes (high seat count, no owner)
insert into public.invite_codes (code, owner_user_id, max_uses, uses_count, active)
values
  ('CAVATALE', null, 500, 0, true),
  ('AMIEVA', null, 100, 0, true)
on conflict (code) do nothing;
