-- FÖRSLAG, inte kört. Inkorgen för meddelanden från sajten (studio-server.md 25). Körs när grundaren har sagt ja.
-- Bara servern läser och skriver: inga regler för besökare, och rättigheterna är borttagna.
create table if not exists public.inbox (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('kontakt', 'angra', 'ide')),
  lang text not null default 'sv' check (lang in ('sv', 'en')),
  email text check (char_length(email) <= 254),
  name text check (char_length(name) <= 120),
  data jsonb not null default '{}'::jsonb check (pg_column_size(data) <= 16000),
  mailed_at timestamptz,
  handled_at timestamptz
);
create index if not exists inbox_created on public.inbox (created_at desc);
comment on table public.inbox is 'Messages from the site: contact, withdrawals and ideas. Service role only. Contact and ideas are removed after 12 months, withdrawals after 24.';

create table if not exists public.votes (
  voter text primary key check (voter ~ '^[0-9a-f]{24}$'),
  votes text[] not null default '{}' check (cardinality(votes) <= 3),
  updated_at timestamptz not null default now()
);
comment on table public.votes is 'Votes on coming products, one row per browser (a random number, nothing about the person). Service role only.';

alter table public.inbox enable row level security;
alter table public.votes enable row level security;
revoke all on public.inbox, public.votes from anon, authenticated;

-- the time the privacy policy promises
select cron.schedule('inkorg-stada', '37 2 * * *', $job$
  delete from public.inbox where (kind <> 'angra' and created_at < now() - interval '12 months') or created_at < now() - interval '24 months';
  delete from public.votes where updated_at < now() - interval '12 months';
$job$);
