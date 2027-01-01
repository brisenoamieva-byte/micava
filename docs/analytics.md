# Analítica de producto (Sprint 1)

Embudo: **visita → registro → primera historia → compartir → invitar**, con atribución de origen.

- Tabla: `public.product_events` (migración `supabase/migrations/024_product_events.sql`).
- Cliente: `src/lib/telemetry.ts` → `track(event, props)`.
- Endpoint: `POST /api/events` (204; 400 si el JSON no es válido, el evento no está en la allowlist o pesa más de 4 KB; 429 a partir de 60 eventos/min por IP).
- Se consulta desde **Supabase → SQL Editor** (no hay política de `SELECT`).

## Privacidad

- No se guardan emails, nombres, nombres de vino, notas ni tokens: `sanitizeProps` descarta las claves que contienen `email`, `name`, `wine`, `token`, `message` o `note`, acepta solo primitivos y corta los strings a 80 caracteres.
- `path` se guarda sin query string, y `/u/<handle>` se normaliza a `/u/:handle`.
- `referrer` guarda solo el host externo.
- La IP se guarda como `ip_hash = sha256(ip + TELEMETRY_SALT)[0:16]`. Conviene definir `TELEMETRY_SALT` en Vercel.
- `anon_id` es un UUID aleatorio guardado en `localStorage` (`cavatale.anon_id`).
- `track` no envía nada con Do Not Track (`navigator.doNotTrack === "1"`) ni en `next dev`. Para probar en local usa `npm run build && npm run start`.
- La política RLS solo permite `user_id` nulo o igual a `auth.uid()`.

## Atribución

`captureAttribution()` guarda una vez por sesión de navegador (`sessionStorage` `cavatale.attr`) los parámetros `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `ref` y el host del referrer. Cada evento los envía en `utm`.

| Enlace | Parámetros |
| --- | --- |
| Compartir ficha por WhatsApp (`buildWineShareText`) | `utm_source=whatsapp&utm_medium=share&utm_campaign=wine` |
| Compartir "para la mesa" (`buildMesaShareText`) | `utm_source=whatsapp&utm_medium=share&utm_campaign=mesa` |
| Invitación (`buildRegistroInviteUrl`) | `utm_source=invite&utm_medium=whatsapp` (+ `codigo`, `lang`) |
| Cava pública compartida/copiada | `ref=<handle>&utm_source=whatsapp&utm_medium=share&utm_campaign=cellar` |
| CTA de registro en cava pública | `/registro?from=public&utm_source=public_cellar` |

## Eventos

| Evento | Dónde | Props |
| --- | --- | --- |
| `landing_view` | Landing (`src/app/page.tsx`) al montar | — |
| `cta_clicked` | Landing, páginas de vino (`/w/...`) y cavas públicas (`/u/...`) | `cta`: `primary` \| `signin` \| `invite` \| `try`; `position`: `header` \| `hero` \| `how` \| `public_page` \| `public_cellar`; `loggedIn` (solo landing) |
| `signup_started` | `RegisterForm`, primer envío o primer clic en Google | `method`: `email` \| `google` |
| `signup_completed` | `RegisterForm` (email); `TelemetryBoot` al volver de Google | `method`; `pending` (email sin confirmar) |
| `login_completed` | `LoginForm` (email); `TelemetryBoot` al volver de Google | `method` |
| `scan_started` | `EncuentroModal` | `source: encounter`, `images` |
| `scan_succeeded` | `EncuentroModal` | `source`, `confidence` |
| `scan_failed` | `EncuentroModal` | `source`, `reason`: `low_confidence` \| `aborted` \| `offline` \| `error` |
| `story_generated` | `EncuentroModal`, `WineDetail` | `source`: `encounter` \| `cellar`; `thin`; `correction` |
| `wine_added` | `/cava` | `source`: `scan` \| `manual` \| `import`; `count` |
| `share_clicked` | `WineDetail`, `EncuentroModal`, `ShareCavaModal` | `kind`: `full` \| `mesa` \| `cellar` \| `card`; `source` / `channel` |
| `invite_link_copied` | `InviteClubCard` | `channel`: `copy` \| `whatsapp` |
| `public_cellar_viewed` | `PublicCellarView` al montar | `context`: `standalone`; `guest` |
| `install_prompt_shown` | `InstallAppHint` | `platform`: `android` \| `ios` |
| `pwa_installed` | `PwaRegister` (`appinstalled`) | — |
| `try_opened` | `/try` al montar | — |
| `try_scan_started` | `/try` | `images` |
| `try_scan_succeeded` | `/try` | — |
| `try_story_succeeded` | `/try` | — |
| `try_cta_signup_clicked` | `/try` | `source`: `save` \| `header` |
| `share_card_created` | `WineDetail`, `EncuentroModal` | `source`: `cellar` \| `encounter`; `outcome`: `shared` \| `cancelled` \| `downloaded` \| `failed` |
| `push_enabled` | `DrinkWindowNotifyOptIn` al aceptar avisos push | — |
| `push_disabled` | `DrinkWindowNotifyOptIn` al desactivar avisos push | — |

El escaneo por código de barras quedó descartado. La app ya no envía `barcode_scanned`, `barcode_found` ni `barcode_not_found`. Esos nombres siguen permitidos en la tabla por si quedó alguna fila antigua.

## Consultas

### 1. Embudo semanal (landing → registro → primera historia)

Usa `anon_id` porque el mismo navegador pasa de visitante a usuario.

```sql
with weekly as (
  select
    date_trunc('week', created_at) as week,
    anon_id,
    bool_or(event = 'landing_view') as visited,
    bool_or(event = 'signup_completed') as signed_up,
    bool_or(event = 'story_generated') as told_story
  from public.product_events
  where created_at >= now() - interval '12 weeks'
    and anon_id is not null
  group by 1, 2
)
select
  week::date,
  count(*) filter (where visited) as visitors,
  count(*) filter (where signed_up) as signups,
  count(*) filter (where signed_up and told_story) as signups_with_story,
  round(100.0 * count(*) filter (where signed_up)
    / nullif(count(*) filter (where visited), 0), 1) as visit_to_signup_pct,
  round(100.0 * count(*) filter (where signed_up and told_story)
    / nullif(count(*) filter (where signed_up), 0), 1) as signup_to_story_pct
from weekly
group by 1
order by 1 desc;
```

### 2. Activación (< 10 min entre registro y primera historia)

Toma la fecha de alta de `auth.users`, así no depende de que el evento de registro haya llegado.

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
  count(*) filter (where fs.at is not null) as activated_ever,
  round(100.0 * count(*) filter (where fs.at <= u.created_at + interval '10 minutes')
    / nullif(count(*), 0), 1) as activation_10m_pct
from auth.users u
left join first_story fs on fs.user_id = u.id
where u.created_at >= now() - interval '12 weeks'
group by 1
order by 1 desc;
```

### 3. Share rate (usuarios que comparten / usuarios activos)

```sql
select
  date_trunc('week', created_at)::date as week,
  count(distinct user_id) as active_users,
  count(distinct user_id) filter (where event = 'share_clicked') as sharers,
  round(100.0 * count(distinct user_id) filter (where event = 'share_clicked')
    / nullif(count(distinct user_id), 0), 1) as share_rate_pct
from public.product_events
where user_id is not null
  and created_at >= now() - interval '12 weeks'
group by 1
order by 1 desc;
```

### 4. K-factor (invitaciones canjeadas vs enviadas)

Solo se cuentan los códigos personales (`owner_user_id` no nulo); los códigos maestros (`CAVATALE`, `AMIEVA`) no son virales.

```sql
with sent as (
  select date_trunc('week', created_at) as week,
         count(*) as invites_sent,
         count(distinct user_id) as inviters
  from public.product_events
  where event = 'invite_link_copied'
  group by 1
),
redeemed as (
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
  coalesce(s.week, r.week, m.week)::date as week,
  coalesce(s.invites_sent, 0) as invites_sent,
  coalesce(s.inviters, 0) as inviters,
  coalesce(r.invites_redeemed, 0) as invites_redeemed,
  round(coalesce(r.invites_redeemed, 0)::numeric
    / nullif(s.invites_sent, 0), 2) as redeemed_per_sent,
  round(coalesce(r.invites_redeemed, 0)::numeric
    / nullif(m.active_users, 0), 2) as k_factor
from sent s
full join redeemed r on r.week = s.week
full join members m on m.week = coalesce(s.week, r.week)
where coalesce(s.week, r.week, m.week) >= now() - interval '12 weeks'
order by 1 desc;
```

### Control rápido

```sql
select event, count(*) from public.product_events group by 1 order by 2 desc;
```
