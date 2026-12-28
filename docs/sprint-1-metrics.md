# Metas del Sprint 1

Consultas para el **SQL Editor** de Supabase. El embudo vive en `public.product_events`. `track` no escribe en `next dev`; para medir en local usa `npm run build && npm run start`.

| Meta | Objetivo |
| --- | --- |
| Visita → `/try` | ≥ 20% |
| `/try` → registro | ≥ 25% |
| Registro → primera historia en menos de 10 min | ≥ 60% |
| `share_clicked` por usuario activo semanal | ≥ 0.3 |
| K-factor | ≥ 0.4 |

## 1. Visita → `/try` y `/try` → registro

La visita es `landing_view`. El paso por la prueba es `try_opened`. El registro es `signup_completed` en el mismo `anon_id`.

```sql
with weekly as (
  select
    date_trunc('week', created_at) as week,
    anon_id,
    bool_or(event = 'landing_view') as visited,
    bool_or(event = 'try_opened') as tried,
    bool_or(event = 'signup_completed') as signed_up
  from public.product_events
  where created_at >= now() - interval '12 weeks'
    and anon_id is not null
  group by 1, 2
)
select
  week::date,
  count(*) filter (where visited) as visitors,
  count(*) filter (where tried) as try_visitors,
  count(*) filter (where tried and signed_up) as try_signups,
  round(100.0 * count(*) filter (where visited and tried)
    / nullif(count(*) filter (where visited), 0), 1) as visit_to_try_pct,
  round(100.0 * count(*) filter (where tried and signed_up)
    / nullif(count(*) filter (where tried), 0), 1) as try_to_signup_pct
from weekly
group by 1
order by 1 desc;
```

Objetivo: `visit_to_try_pct` ≥ 20 y `try_to_signup_pct` ≥ 25.

## 2. Registro → primera historia en menos de 10 minutos

```sql
with first_story as (
  select user_id, min(created_at) as at
  from public.product_events
  where event = 'story_generated' and user_id is not null
  group by 1
)
select
  date_trunc('week', u.created_at)::date as signup_week,
  count(*) as signups,
  count(*) filter (where fs.at <= u.created_at + interval '10 minutes') as activated_10m,
  round(100.0 * count(*) filter (where fs.at <= u.created_at + interval '10 minutes')
    / nullif(count(*), 0), 1) as activation_10m_pct
from auth.users u
left join first_story fs on fs.user_id = u.id
where u.created_at >= now() - interval '12 weeks'
group by 1
order by 1 desc;
```

Objetivo: `activation_10m_pct` ≥ 60.

## 3. `share_clicked` por usuario activo semanal

Cuenta cada clic, no solo a quien compartió al menos una vez. Incluye `kind = card`.

```sql
select
  date_trunc('week', created_at)::date as week,
  count(distinct user_id) as active_users,
  count(*) filter (where event = 'share_clicked') as shares,
  round(
    count(*) filter (where event = 'share_clicked')::numeric
      / nullif(count(distinct user_id), 0),
    2
  ) as shares_per_active
from public.product_events
where user_id is not null
  and created_at >= now() - interval '12 weeks'
group by 1
order by 1 desc;
```

Objetivo: `shares_per_active` ≥ 0.3.

## 4. K-factor

Invitaciones canjeadas de códigos personales, divididas entre usuarios activos. Los códigos maestros no entran.

```sql
with redeemed as (
  select date_trunc('week', r.redeemed_at) as week,
         count(*) as invites_redeemed
  from public.invite_redemptions r
  join public.invite_codes c on c.id = r.code_id
  where c.owner_user_id is not null
  group by 1
),
members as (
  select date_trunc('week', created_at) as week,
         count(distinct user_id) as active_users
  from public.product_events
  where user_id is not null
  group by 1
)
select
  coalesce(r.week, m.week)::date as week,
  coalesce(r.invites_redeemed, 0) as invites_redeemed,
  coalesce(m.active_users, 0) as active_users,
  round(coalesce(r.invites_redeemed, 0)::numeric
    / nullif(m.active_users, 0), 2) as k_factor
from redeemed r
full join members m on m.week = r.week
where coalesce(r.week, m.week) >= now() - interval '12 weeks'
order by 1 desc;
```

Objetivo: `k_factor` ≥ 0.4.
