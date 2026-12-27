-- One row per synced record (title, collection or history entry), private to its owner.
create sequence if not exists public.records_seq;

create table if not exists public.records (
  user_id    uuid    not null default auth.uid() references auth.users (id) on delete cascade,
  kind       text    not null check (kind in ('items', 'collections', 'events')),
  id         text    not null check (length(id) <= 200),
  data       jsonb   not null,
  updated_at bigint  not null,              -- when the device made the edit, in ms
  deleted    boolean not null default false,
  seq        bigint  not null default nextval('public.records_seq'),
  primary key (user_id, kind, id)
);
create index if not exists records_pull on public.records (user_id, seq);

alter table public.records enable row level security;

drop policy if exists "own records" on public.records;
create policy "own records" on public.records for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on public.records from anon;
grant select, insert, update, delete on public.records to authenticated;
grant usage on sequence public.records_seq to authenticated;

-- Saves a batch, keeping whichever copy of each record was edited last.
create or replace function public.push_records(records jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  -- One push at a time per user, so a device can never read past a seq that has yet to commit.
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 0));
  insert into public.records as r (user_id, kind, id, data, updated_at, deleted)
  select auth.uid(), x.kind, x.id, x.data, x.updated_at, x.deleted
  from jsonb_to_recordset(records)
    as x(kind text, id text, data jsonb, updated_at bigint, deleted boolean)
  on conflict (user_id, kind, id) do update
    set data = excluded.data, updated_at = excluded.updated_at, deleted = excluded.deleted,
        seq = nextval('public.records_seq')
    where excluded.updated_at > r.updated_at;
end $$;
revoke all on function public.push_records(jsonb) from public, anon;
grant execute on function public.push_records(jsonb) to authenticated;
