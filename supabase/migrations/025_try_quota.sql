-- Anonymous /try quota: one free bottle flow per IP per day, plus a global daily cap.
-- Paste in the Supabase SQL Editor (once). Safe to re-run.

create table if not exists public.try_quota (
  ip_hash text not null,
  day date not null default current_date,
  count int not null default 0,
  primary key (ip_hash, day)
);

alter table public.try_quota enable row level security;

-- No policies: only the security-definer function below may read or write.

create or replace function public.consume_try_quota(p_hash text, p_limit int)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ok boolean;
begin
  if p_hash is null or length(p_hash) < 1 or p_limit is null or p_limit < 1 then
    return false;
  end if;

  insert into public.try_quota (ip_hash, day, count)
  values (p_hash, current_date, 1)
  on conflict (ip_hash, day) do update
    set count = public.try_quota.count + 1
    where public.try_quota.count < p_limit
  returning true into v_ok;

  return coalesce(v_ok, false);
end;
$$;

grant execute on function public.consume_try_quota(text, int) to anon, authenticated;
