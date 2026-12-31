-- Prima 2020: the first score (3.5) was set before scores were read from sources.
-- Worked out again with the current rules, it is 4.2. Safe to run more than once.
update public.library_entries
set data = '{"rating":4.2,"parts":{"market":3.8,"taste":4.5,"originality":5,"story":4.5,"table":4.5},"evidence":null,"vivino":3.8,"wineSearcher100":null,"source":"vivino","confidence":"medium","matchKind":"all_vintages"}'::jsonb,
    checked_at = now(),
    locked = true
where part = 'score'
  and wine_key in (
    'san-roman|prima|2020|tinto|garnacha+tempranillo|espana|toro|_|_',
    'san-roman|prima|2020|tinto|garnacha+tempranillo|espana|toro|_|14m',
    'san-roman|prima|2020|tinto|tempranillo|espana|toro|_|_',
    'san-roman|prima|2020|tinto|tempranillo|espana|toro|_|14m'
  );
