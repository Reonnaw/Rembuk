-- REMBUK studio schema.
-- Every row carries user_id. Composite foreign keys on (id, user_id) make it
-- impossible to attach a row to a parent that belongs to someone else.

create table public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 80),
  wallet_address text,
  created_at timestamptz not null default now()
);

create table public.artworks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.users (id) on delete cascade,
  title text check (char_length(title) <= 200),
  description text check (char_length(description) <= 4000),
  image_path text not null unique,
  mime_type text not null check (mime_type in ('image/png', 'image/jpeg', 'image/webp')),
  byte_size integer not null check (byte_size > 0),
  width integer not null check (width > 0),
  height integer not null check (height > 0),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

create table public.discussions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  artwork_id uuid not null,
  objective text not null check (
    objective in ('artwork_evaluation', 'creative_development', 'market_analysis', 'prepare_for_selling')
  ),
  intention text not null check (char_length(intention) between 1 and 2000),
  desired_outcome text not null check (char_length(desired_outcome) between 1 and 2000),
  status text not null default 'queued' check (
    status in ('queued', 'running', 'awaiting_artist', 'reported', 'failed')
  ),
  agents text[] not null default '{}' check (agents <@ array['lumi', 'rana', 'nara', 'kavi']),
  plan_reason text,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (artwork_id, user_id) references public.artworks (id, user_id) on delete cascade
);

create table public.agent_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  discussion_id uuid not null,
  author text not null check (author in ('artist', 'orchestrator', 'lumi', 'rana', 'nara', 'kavi')),
  body text not null check (char_length(body) between 1 and 8000),
  requested_agents text[] not null default '{}'
    check (requested_agents <@ array['lumi', 'rana', 'nara', 'kavi']),
  market_notes jsonb not null default '[]',
  created_at timestamptz not null default now(),
  foreign key (discussion_id, user_id) references public.discussions (id, user_id) on delete cascade
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  discussion_id uuid not null,
  version integer not null check (version > 0),
  sections jsonb not null,
  recommendations jsonb not null default '[]',
  created_at timestamptz not null default now(),
  unique (discussion_id, version),
  foreign key (discussion_id, user_id) references public.discussions (id, user_id) on delete cascade
);

create table public.artwork_hashes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  artwork_id uuid not null unique,
  algorithm text not null default 'SHA-256' check (algorithm = 'SHA-256'),
  hash text not null check (hash ~ '^[0-9a-f]{64}$'),
  -- Informational. Written with the artist's own session, so the backend must
  -- hash the stored file again before it registers anything on a chain.
  server_checked boolean not null default false,
  network text,
  tx_ref text,
  simulated boolean not null default false,
  created_at timestamptz not null default now(),
  unique (id, artwork_id, user_id),
  foreign key (artwork_id, user_id) references public.artworks (id, user_id) on delete cascade
);

create table public.certificates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  artwork_id uuid not null unique,
  hash_id uuid not null,
  reference text not null unique,
  artwork_title text not null,
  artist_name text not null check (char_length(artist_name) between 1 and 120),
  wallet_address text,
  created_at timestamptz not null default now(),
  foreign key (hash_id, artwork_id, user_id)
    references public.artwork_hashes (id, artwork_id, user_id) on delete cascade
);

create table public.nft_assets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  artwork_id uuid not null,
  name text not null,
  description text not null,
  license text not null,
  network text,
  contract_address text,
  token_id text,
  tx_ref text,
  simulated boolean not null default false,
  approved_at timestamptz not null,
  created_at timestamptz not null default now(),
  foreign key (artwork_id, user_id) references public.artworks (id, user_id) on delete cascade
);

create index on public.artworks (user_id, created_at);
create index on public.discussions (artwork_id, user_id);
create index on public.agent_messages (discussion_id, created_at);
create index on public.nft_assets (artwork_id, user_id);

-- Profile row for each account, including accounts that predate this migration.

create function public.create_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.users (id, display_name)
  values (
    new.id,
    left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), split_part(new.email, '@', 1), 'Artist'), 80)
  );
  return new;
end;
$$;

revoke execute on function public.create_profile() from public, anon, authenticated;

create trigger create_profile_after_signup
  after insert on auth.users
  for each row execute function public.create_profile();

insert into public.users (id, display_name)
select id, left(coalesce(nullif(split_part(email, '@', 1), ''), 'Artist'), 80)
from auth.users
on conflict (id) do nothing;

-- Row Level Security: signed-in artists see and add only their own rows.

alter table public.users enable row level security;

create policy "own profile: read" on public.users
  for select to authenticated using (id = (select auth.uid()));
create policy "own profile: update" on public.users
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

do $$
declare
  t text;
begin
  foreach t in array array[
    'artworks', 'discussions', 'agent_messages', 'reports', 'artwork_hashes', 'certificates', 'nft_assets'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "own rows: read" on public.%I for select to authenticated using (user_id = (select auth.uid()))', t);
    execute format(
      'create policy "own rows: add" on public.%I for insert to authenticated with check (user_id = (select auth.uid()))', t);
  end loop;

  foreach t in array array['discussions', 'reports', 'artwork_hashes'] loop
    execute format(
      'create policy "own rows: update" on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
end;
$$;

-- Column grants keep the record append-only where it matters: a fingerprint,
-- a certificate, a message or an agent's report text cannot be rewritten.

revoke all on public.users, public.artworks, public.discussions, public.agent_messages,
  public.reports, public.artwork_hashes, public.certificates, public.nft_assets
  from anon, authenticated;

grant select on public.users to authenticated;
grant update (display_name, wallet_address) on public.users to authenticated;

grant select, insert on public.artworks, public.discussions, public.agent_messages,
  public.reports, public.artwork_hashes, public.certificates, public.nft_assets
  to authenticated;

grant update (status, agents, plan_reason) on public.discussions to authenticated;
grant update (recommendations) on public.reports to authenticated;
grant update (network, tx_ref, simulated) on public.artwork_hashes to authenticated;

grant all on public.users, public.artworks, public.discussions, public.agent_messages,
  public.reports, public.artwork_hashes, public.certificates, public.nft_assets
  to service_role;

-- Private bucket. Paths are {user_id}/{artwork_id}. There is no update or delete
-- policy, so the original behind a fingerprint cannot be swapped by a client.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('artworks', 'artworks', false, 10485760, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

create policy "own artwork files: read" on storage.objects
  for select to authenticated
  using (bucket_id = 'artworks' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "own artwork files: upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'artworks' and (storage.foldername(name))[1] = (select auth.uid())::text);
