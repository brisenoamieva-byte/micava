-- Founder-only club pulse: who joined, without exposing emails to other members.
-- Paste in Supabase SQL Editor if this file is not applied automatically.

create or replace function public.is_cavatale_founder()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select exists (
    select 1
    from auth.users u
    where u.id = auth.uid()
      and lower(u.email) = 'brisenoamieva@gmail.com'
  );
$$;

revoke all on function public.is_cavatale_founder() from public, anon;
grant execute on function public.is_cavatale_founder() to authenticated;

create or replace function public.founder_club_pulse()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  v_codes jsonb;
  v_members jsonb;
begin
  if not public.is_cavatale_founder() then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'code', c.code,
        'maxUses', c.max_uses,
        'usesCount', c.uses_count,
        'remaining', greatest(c.max_uses - c.uses_count, 0)
      )
      order by c.code
    ),
    '[]'::jsonb
  )
  into v_codes
  from public.invite_codes c
  where c.owner_user_id is null and c.active = true;

  select coalesce(
    jsonb_agg(row_to_json(m)),
    '[]'::jsonb
  )
  into v_members
  from (
    select
      p.display_name as name,
      u.email,
      p.created_at,
      p.invited_at
    from public.profiles p
    join auth.users u on u.id = p.id
    order by p.created_at desc
    limit 40
  ) m;

  return jsonb_build_object(
    'ok', true,
    'codes', v_codes,
    'members', v_members
  );
end;
$$;

revoke all on function public.founder_club_pulse() from public, anon;
grant execute on function public.founder_club_pulse() to authenticated;
