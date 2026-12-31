-- Tables for the agent backend, and public listing pages.
-- Only the backend writes to these tables, with its secret key. Artists read their own rows.
-- Anyone can read a listing while it is published.

-- Discussions so far were held in English. New ones default to Indonesian.
-- There is no update grant on this column, so the language stays fixed for the whole discussion.
alter table public.discussions
  add column language text not null default 'en' check (language in ('id', 'en'));
alter table public.discussions alter column language set default 'id';

create table public.agent_results (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  discussion_id uuid not null,
  -- The id of the artist message being answered, or 'first_round'.
  request_key text not null,
  agent text not null check (agent in ('orchestrator', 'lumi', 'rana', 'nara', 'kavi')),
  data jsonb not null,
  message_body text check (char_length(message_body) between 1 and 8000),
  market_notes jsonb not null default '[]',
  model text not null,
  created_at timestamptz not null default now(),
  unique (discussion_id, request_key, agent),
  foreign key (discussion_id, user_id) references public.discussions (id, user_id) on delete cascade
);

create table public.action_proposals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  discussion_id uuid not null,
  artwork_id uuid not null,
  request_key text not null,
  action text not null default 'publish_listing' check (action = 'publish_listing'),
  origin text not null check (origin in ('agent', 'artist')),
  supersedes_id uuid references public.action_proposals (id) on delete cascade,
  payload jsonb not null,
  payload_hash text not null check (payload_hash ~ '^[0-9a-f]{64}$'),
  price_range jsonb,
  status text not null default 'proposed' check (
    status in ('proposed', 'approved', 'published', 'rejected', 'superseded')
  ),
  expires_at timestamptz not null default now() + interval '7 days',
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  check (status not in ('approved', 'published') or approved_at is not null),
  foreign key (discussion_id, user_id) references public.discussions (id, user_id) on delete cascade,
  foreign key (artwork_id, user_id) references public.artworks (id, user_id) on delete cascade
);

create unique index action_proposals_one_open on public.action_proposals (discussion_id)
  where status in ('proposed', 'approved');
create index on public.action_proposals (discussion_id, request_key);

create table public.listings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  artwork_id uuid not null,
  proposal_id uuid not null unique,
  payload jsonb not null,
  payload_hash text not null check (payload_hash ~ '^[0-9a-f]{64}$'),
  -- Path in the public listing-images bucket. Cleared after a withdrawal deleted the copy.
  image_path text,
  status text not null default 'published' check (status in ('published', 'withdrawn')),
  published_at timestamptz not null default now(),
  withdrawn_at timestamptz,
  foreign key (artwork_id, user_id) references public.artworks (id, user_id) on delete cascade,
  foreign key (proposal_id, user_id) references public.action_proposals (id, user_id) on delete cascade
);

create unique index listings_one_published on public.listings (artwork_id)
  where status = 'published';
create index on public.listings (user_id, published_at);

-- Results of public web searches. No user_id: rows are shared and only the backend sees them.
create table public.search_cache (
  cache_key text primary key,
  results jsonb not null,
  retrieved_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days'
);
create index on public.search_cache (expires_at);

alter table public.agent_results enable row level security;
alter table public.action_proposals enable row level security;
alter table public.listings enable row level security;
alter table public.search_cache enable row level security;

create policy "own rows: read" on public.agent_results
  for select to authenticated using (user_id = (select auth.uid()));
create policy "own rows: read" on public.action_proposals
  for select to authenticated using (user_id = (select auth.uid()));
create policy "own rows: read" on public.listings
  for select to authenticated using (user_id = (select auth.uid()));
create policy "published: read" on public.listings
  for select to anon, authenticated using (status = 'published');

revoke all on public.agent_results, public.action_proposals, public.listings, public.search_cache
  from anon, authenticated, service_role;

grant select on public.agent_results, public.action_proposals to authenticated;
-- user_id is left out, because these columns are readable on every published listing.
grant select (id, artwork_id, payload, payload_hash, image_path, status, published_at, withdrawn_at)
  on public.listings to authenticated;
grant select (id, payload, image_path, status, published_at) on public.listings to anon;

-- No update grant on payload or payload_hash, not even for the backend.
grant select, insert on public.agent_results, public.action_proposals, public.listings to service_role;
grant update (status, approved_at) on public.action_proposals to service_role;
grant update (status, withdrawn_at, image_path) on public.listings to service_role;
grant select, insert, update, delete on public.search_cache to service_role;

-- Stores a new proposal and closes the open one. With p_base_id, the new row is a revision
-- by the artist, and it fails when that version has been replaced in the meantime.

create function public.open_proposal(
  p_user_id uuid,
  p_discussion_id uuid,
  p_artwork_id uuid,
  p_request_key text,
  p_origin text,
  p_payload jsonb,
  p_payload_hash text,
  p_price_range jsonb,
  p_base_id uuid default null
)
returns public.action_proposals
language plpgsql
set search_path = ''
as $$
declare
  created public.action_proposals;
begin
  if p_base_id is not null then
    perform 1 from public.action_proposals
      where id = p_base_id and user_id = p_user_id and discussion_id = p_discussion_id
        and status <> 'superseded'
      for update;
    if not found then
      raise exception 'proposal_changed';
    end if;
  end if;

  update public.action_proposals set status = 'superseded'
    where discussion_id = p_discussion_id and user_id = p_user_id
      and status in ('proposed', 'approved');

  insert into public.action_proposals (
    user_id, discussion_id, artwork_id, request_key, origin, supersedes_id,
    payload, payload_hash, price_range
  ) values (
    p_user_id, p_discussion_id, p_artwork_id, p_request_key, p_origin, p_base_id,
    p_payload, p_payload_hash, p_price_range
  ) returning * into created;
  return created;
end;
$$;

-- Copies an approved proposal into a listing. The caller sends an id and a hash, never content.
-- Calling it again for the same proposal returns the same listing.

create function public.publish_listing(
  p_user_id uuid,
  p_proposal_id uuid,
  p_payload_hash text,
  p_image_path text
)
returns public.listings
language plpgsql
set search_path = ''
as $$
declare
  proposal public.action_proposals;
  listing public.listings;
begin
  select * into proposal from public.action_proposals
    where id = p_proposal_id and user_id = p_user_id
    for update;
  if not found then
    raise exception 'not_found';
  end if;
  if proposal.payload_hash <> p_payload_hash then
    raise exception 'proposal_changed';
  end if;
  if proposal.status = 'published' then
    select * into listing from public.listings where proposal_id = proposal.id;
    return listing;
  end if;
  if proposal.status <> 'approved' or proposal.approved_at < now() - interval '24 hours' then
    raise exception 'not_approved';
  end if;
  if coalesce(proposal.payload -> 'price', 'null'::jsonb) = 'null'::jsonb then
    raise exception 'price_missing';
  end if;
  if coalesce(proposal.payload ->> 'contact', '') = '' then
    raise exception 'contact_missing';
  end if;
  if exists (
    select 1 from public.listings
      where artwork_id = proposal.artwork_id and status = 'published'
  ) then
    raise exception 'listing_exists';
  end if;

  insert into public.listings (user_id, artwork_id, proposal_id, payload, payload_hash, image_path)
    values (
      proposal.user_id, proposal.artwork_id, proposal.id,
      proposal.payload, proposal.payload_hash, p_image_path
    )
    returning * into listing;
  update public.action_proposals set status = 'published' where id = proposal.id;
  return listing;
end;
$$;

revoke execute on function
  public.open_proposal(uuid, uuid, uuid, text, text, jsonb, text, jsonb, uuid),
  public.publish_listing(uuid, uuid, text, text)
  from public, anon, authenticated;
grant execute on function
  public.open_proposal(uuid, uuid, uuid, text, text, jsonb, text, jsonb, uuid),
  public.publish_listing(uuid, uuid, text, text)
  to service_role;

-- Reduced copies for listing pages. The originals stay in the private artworks bucket.
-- There is no storage policy for this bucket, so only the backend can add or delete files.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('listing-images', 'listing-images', true, 2097152, array['image/jpeg'])
on conflict (id) do nothing;
