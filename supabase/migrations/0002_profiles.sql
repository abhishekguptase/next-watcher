-- Profiles, usernames and signing in with a username. Run it after 0001; running it again is safe.
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.profiles (
  user_id    uuid   primary key references auth.users (id) on delete cascade,
  username   text   not null unique check (username ~ '^[a-z0-9_.]{3,20}$'),
  data       jsonb  not null default '{}' check (length(data::text) < 2000000),
  updated_at bigint not null default 1,      -- when the device made the edit, in ms
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

drop policy if exists "see own profile" on public.profiles;
create policy "see own profile" on public.profiles for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "edit own profile" on public.profiles;
create policy "edit own profile" on public.profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (username, data, updated_at) on public.profiles to authenticated;

-- The wanted name if it is valid and free, otherwise one like it.
create or replace function public.free_username(wanted text)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  base text := left(regexp_replace(lower(coalesce(wanted, '')), '[^a-z0-9_.]', '', 'g'), 20);
  pick text := base;
begin
  perform pg_advisory_xact_lock(hashtextextended('nexus.username', 0));
  while length(pick) < 3 or exists (select 1 from public.profiles where username = pick) loop
    pick := coalesce(nullif(left(base, 14), ''), 'user') || (100000 + floor(random() * 900000))::int;
  end loop;
  return pick;
end $$;
revoke all on function public.free_username(text) from public, anon, authenticated;

-- Every new account gets a profile. This never blocks a sign-up: a taken name gets digits added.
create or replace function public.create_profile()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (user_id, username, data) values (
    new.id,
    public.free_username(coalesce(new.raw_user_meta_data ->> 'username', split_part(new.email, '@', 1))),
    jsonb_strip_nulls(jsonb_build_object('name', left(new.raw_user_meta_data ->> 'name', 60)))
  ) on conflict (user_id) do nothing;
  return new;
end $$;
revoke all on function public.create_profile() from public, anon, authenticated;
drop trigger if exists create_profile on auth.users;
create trigger create_profile after insert on auth.users for each row execute function public.create_profile();

-- Accounts made before this file existed.
do $$
declare u record;
begin
  for u in select id, email from auth.users where id not in (select user_id from public.profiles) loop
    insert into public.profiles (user_id, username) values (u.id, public.free_username(split_part(u.email, '@', 1)));
  end loop;
end $$;

create or replace function public.username_available(name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.profiles
    where username = lower(trim(name)) and user_id is distinct from auth.uid())
$$;
revoke all on function public.username_available(text) from public;
grant execute on function public.username_available(text) to anon, authenticated;

-- Wrong guesses per username, so passwords can't be tried without limit. Nobody can read it.
create table if not exists public.sign_in_attempts (username text not null, at timestamptz not null default now());
create index if not exists sign_in_attempts_name on public.sign_in_attempts (username, at);
alter table public.sign_in_attempts enable row level security;
revoke all on public.sign_in_attempts from anon, authenticated;

-- Supabase signs people in by email. This gives the email behind a username, but only to someone
-- who also has the right password, so a username on its own reveals nothing.
create or replace function public.email_for_sign_in(name text, password text)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  wanted text := lower(trim(name));
  found_email text;
  hash text;
begin
  select u.email, u.encrypted_password into found_email, hash
    from public.profiles p join auth.users u on u.id = p.user_id where p.username = wanted;
  if hash is null or hash not like '$2%' then return null; end if;
  -- One guess at a time per username, so guesses sent together are still counted.
  perform pg_advisory_xact_lock(hashtextextended('nexus.sign-in.' || wanted, 0));
  delete from public.sign_in_attempts where at < now() - interval '15 minutes';
  if (select count(*) from public.sign_in_attempts a where a.username = wanted) >= 10 then
    raise exception 'too many attempts';
  end if;
  if extensions.crypt(password, hash) = hash then
    delete from public.sign_in_attempts a where a.username = wanted;
    return found_email;
  end if;
  insert into public.sign_in_attempts (username) values (wanted);
  return null;
end $$;
revoke all on function public.email_for_sign_in(text, text) from public;
grant execute on function public.email_for_sign_in(text, text) to anon, authenticated;

-- Lets the API see the new table and functions straight away.
notify pgrst, 'reload schema';
