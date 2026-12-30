-- Cavatale Library: one shared record per wine and vintage.
-- Paste in the Supabase SQL Editor (once). Safe to re-run.
-- The server also needs SUPABASE_SERVICE_ROLE_KEY; without it the app works as before.

create table if not exists public.library_wines (
  key text primary key,
  name text not null,
  winery text not null,
  vintage int,
  type text not null default '',
  grape text not null default '',
  aging text not null default '',
  country text not null default '',
  region text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.library_entries (
  wine_key text not null references public.library_wines (key) on delete cascade,
  part text not null check (part in ('score', 'price', 'story')),
  -- score: ''. price: country (MX). story: language, country and mode (es:MX:cellar).
  variant text not null default '',
  data jsonb not null,
  checked_at timestamptz not null default now(),
  -- Reviewed by Cavatale: never expires, never overwritten by a lookup.
  locked boolean not null default false,
  primary key (wine_key, part, variant)
);

alter table public.library_wines enable row level security;
alter table public.library_entries enable row level security;

-- No policies: visitors and signed-in users cannot read or write these tables.
revoke all on public.library_wines from anon, authenticated;
revoke all on public.library_entries from anon, authenticated;
grant select, insert, update, delete on public.library_wines to service_role;
grant select, insert, update, delete on public.library_entries to service_role;

-- Scores already published in Bottle Stories 001, 002 and 003. The key holds every
-- label fact, so each wine is listed with the ways its label is usually filled in.
insert into public.library_wines (key, name, winery, vintage, type, grape, aging, country, region)
values
  ('podere-414|morellino-di-scansano|2023|tinto|sangiovese|italia|toscana|_|_', 'Morellino di Scansano', 'Podere 414', 2023, 'Tinto', 'Sangiovese', '', 'Italia', 'Toscana'),
  ('podere-414|morellino-di-scansano|2023|tinto|sangiovese|italia|toscana|_|12m', 'Morellino di Scansano', 'Podere 414', 2023, 'Tinto', 'Sangiovese', '12 meses', 'Italia', 'Toscana'),
  ('ramon-bilbao|_|2021|tinto|tempranillo|espana|rioja|crianza|_', 'Ramón Bilbao Crianza', 'Ramón Bilbao', 2021, 'Tinto', 'Tempranillo', '', 'España', 'Rioja'),
  ('ramon-bilbao|_|2021|tinto|tempranillo|espana|rioja|crianza|14m', 'Ramón Bilbao Crianza', 'Ramón Bilbao', 2021, 'Tinto', 'Tempranillo', '14 meses', 'España', 'Rioja'),
  ('san-roman|prima|2020|tinto|garnacha+tempranillo|espana|toro|_|_', 'Prima', 'San Román', 2020, 'Tinto', 'Tempranillo, Garnacha', '', 'España', 'Toro'),
  ('san-roman|prima|2020|tinto|garnacha+tempranillo|espana|toro|_|14m', 'Prima', 'San Román', 2020, 'Tinto', 'Tempranillo, Garnacha', '14 meses', 'España', 'Toro'),
  ('san-roman|prima|2020|tinto|tempranillo|espana|toro|_|_', 'Prima', 'San Román', 2020, 'Tinto', 'Tempranillo', '', 'España', 'Toro'),
  ('san-roman|prima|2020|tinto|tempranillo|espana|toro|_|14m', 'Prima', 'San Román', 2020, 'Tinto', 'Tempranillo', '14 meses', 'España', 'Toro')
on conflict (key) do nothing;

insert into public.library_entries (wine_key, part, data, locked)
select key, 'score', '{"rating":3.8,"parts":{"market":3.9,"taste":3.5,"originality":4,"story":3.5,"table":4.5},"evidence":null,"vivino":3.9,"wineSearcher100":null,"source":"vivino","confidence":"medium","matchKind":"all_vintages"}'::jsonb, true
from public.library_wines
where key in (
  'podere-414|morellino-di-scansano|2023|tinto|sangiovese|italia|toscana|_|_',
  'podere-414|morellino-di-scansano|2023|tinto|sangiovese|italia|toscana|_|12m'
)
on conflict (wine_key, part, variant) do nothing;

insert into public.library_entries (wine_key, part, data, locked)
select key, 'score', '{"rating":3.6,"parts":{"market":4,"taste":3.5,"originality":2.5,"story":3.5,"table":3.5},"evidence":null,"vivino":4,"wineSearcher100":null,"source":"vivino","confidence":"medium","matchKind":"all_vintages"}'::jsonb, true
from public.library_wines
where key in (
  'ramon-bilbao|_|2021|tinto|tempranillo|espana|rioja|crianza|_',
  'ramon-bilbao|_|2021|tinto|tempranillo|espana|rioja|crianza|14m'
)
on conflict (wine_key, part, variant) do nothing;

insert into public.library_entries (wine_key, part, data, locked)
select key, 'score', '{"rating":3.5,"parts":{"market":3.8,"taste":3.5,"originality":2,"story":3.5,"table":4.5},"evidence":null,"vivino":3.8,"wineSearcher100":null,"source":"vivino","confidence":"medium","matchKind":"all_vintages"}'::jsonb, true
from public.library_wines
where key in (
  'san-roman|prima|2020|tinto|garnacha+tempranillo|espana|toro|_|_',
  'san-roman|prima|2020|tinto|garnacha+tempranillo|espana|toro|_|14m',
  'san-roman|prima|2020|tinto|tempranillo|espana|toro|_|_',
  'san-roman|prima|2020|tinto|tempranillo|espana|toro|_|14m'
)
on conflict (wine_key, part, variant) do nothing;
