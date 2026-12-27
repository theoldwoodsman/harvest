-- Run once in a NEW Supabase project's SQL editor. Uses established Supabase
-- Auth and PostgreSQL permissions. No client receives a privileged database key.
begin;
create table public.harvest_households (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references auth.users(id) on delete cascade,
  invite uuid not null unique default gen_random_uuid(),
  document jsonb not null,
  revision bigint not null default 1,
  updated_at timestamptz not null default now(),
  constraint harvest_size check (octet_length(document::text) <= 2000000),
  constraint harvest_shape check (coalesce(jsonb_typeof(document)='object' and document->>'schema'='1' and jsonb_typeof(document->'plans')='array' and jsonb_typeof(document->'recipes')='array',false))
);
create table public.harvest_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  household_id uuid not null references public.harvest_households(id) on delete cascade
);
create index harvest_members_household_idx on public.harvest_members(household_id);
create index harvest_households_owner_idx on public.harvest_households(owner);
alter table public.harvest_households enable row level security;
alter table public.harvest_members enable row level security;
-- Tables intentionally have no direct API grants or policies. The narrow RPCs
-- below authenticate AND authorize every operation, with a pinned search_path.
revoke all on public.harvest_households,public.harvest_members from anon,authenticated;

create function public.harvest_read() returns jsonb
language sql security definer set search_path = '' as $$
  select jsonb_build_object('id',h.id,'owner',h.owner,'revision',h.revision,'document',h.document,'invite',case when h.owner=auth.uid() then h.invite else null end)
  from public.harvest_households h join public.harvest_members m on m.household_id=h.id where m.user_id=auth.uid();
$$;
create function public.harvest_create(p_document jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare hid uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if exists(select 1 from public.harvest_members where user_id=auth.uid()) then raise exception 'This account already has a household; open it instead'; end if;
  insert into public.harvest_households(owner,document) values(auth.uid(),p_document) returning id into hid;
  insert into public.harvest_members(user_id,household_id) values(auth.uid(),hid);
  return public.harvest_read();
end $$;
create function public.harvest_join(p_invite text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare hid uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if exists(select 1 from public.harvest_members where user_id=auth.uid()) then raise exception 'This account already has a household; open it instead'; end if;
  select id into hid from public.harvest_households where invite::text=p_invite for update;
  if hid is null then raise exception 'Invalid invite code'; end if;
  if (select count(*) from public.harvest_members where household_id=hid)>=2 then raise exception 'This household already has two members'; end if;
  insert into public.harvest_members(user_id,household_id) values(auth.uid(),hid);
  return public.harvest_read();
end $$;
create function public.harvest_write(p_expected bigint,p_document jsonb) returns bigint
language plpgsql security definer set search_path = '' as $$
declare next_revision bigint;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  update public.harvest_households h set document=p_document,revision=revision+1,updated_at=now()
  where h.revision=p_expected and exists(select 1 from public.harvest_members m where m.household_id=h.id and m.user_id=auth.uid())
  returning revision into next_revision;
  return next_revision;
end $$;
create function public.harvest_rotate_invite() returns uuid
language plpgsql security definer set search_path = '' as $$
declare code uuid;
begin
  update public.harvest_households set invite=gen_random_uuid() where owner=auth.uid() returning invite into code;
  if code is null then raise exception 'Only the household owner can replace the invite'; end if;
  return code;
end $$;
revoke all on function public.harvest_read(), public.harvest_create(jsonb),public.harvest_join(text),public.harvest_write(bigint,jsonb),public.harvest_rotate_invite() from public,anon;
grant execute on function public.harvest_read(), public.harvest_create(jsonb),public.harvest_join(text),public.harvest_write(bigint,jsonb),public.harvest_rotate_invite() to authenticated;
commit;
