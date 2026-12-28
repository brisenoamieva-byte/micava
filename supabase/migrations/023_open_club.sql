-- Open club: anyone can create a cellar. Invite codes stay optional.
-- Paste in the Supabase SQL Editor (once). Safe to re-run.

alter table public.profiles
  add column if not exists invited_at timestamptz;

-- Existing accounts keep access. New accounts get invited_at from handle_new_user.
update public.profiles
set invited_at = coalesce(invited_at, created_at, now())
where invited_at is null;

-- Same signup hook as schema.sql, and the new profile is already a member.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name, bottle_pledge, invited_at)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data->>'display_name',
      new.raw_user_meta_data->>'full_name',
      new.raw_user_meta_data->>'name',
      split_part(new.email, '@', 1)
    ),
    coalesce((new.raw_user_meta_data->>'bottle_pledge')::boolean, false),
    now()
  );

  insert into public.cellars (user_id, name, cols, rows, sort_order)
  values (
    new.id,
    'Principal',
    12,
    array['A','B','C','D','E','F'],
    0
  );

  return new;
end;
$$;

-- Any signed-in member gets a personal 3-seat code.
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

-- invited_at is now set at signup, so "already a member" can no longer mean
-- "already redeemed". A valid optional code still consumes one seat, once.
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
    select 1 from public.invite_redemptions r where r.redeemed_by = v_uid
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
  set invited_at = coalesce(invited_at, now())
  where id = v_uid;

  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.redeem_invite_code(text) to authenticated;
