import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { beforeAll, expect, it } from 'vitest'

const A = '00000000-0000-0000-0000-00000000000a', B = '00000000-0000-0000-0000-00000000000b'
let pg: PGlite

const as = async (user: string, sql: string, params: unknown[] = []) => {
  await pg.exec(`reset role; set request.uid = '${user}'; set role authenticated;`)
  return (await pg.query<Record<string, any>>(sql, params)).rows
}
const push = (user: string, notes: string, updated_at: number) =>
  as(user, 'select public.push_records($1::jsonb)',
    [JSON.stringify([{ kind: 'items', id: 'x', data: { notes }, updated_at, deleted: false }])])

beforeAll(async () => {
  pg = new PGlite()
  // The parts of Supabase the migration relies on.
  await pg.exec(`
    create role anon; create role authenticated; create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select current_setting('request.uid')::uuid $$;
    grant usage on schema auth to authenticated, anon;
    insert into auth.users values ('${A}'), ('${B}');`)
  const sql = readFileSync('supabase/migrations/0001_records.sql', 'utf8')
  await pg.exec(sql)
  await pg.exec(sql) // safe to run twice
}, 60_000)

it('keeps the newest copy and moves its seq forward', async () => {
  await push(A, 'first', 10)
  const [{ seq }] = await as(A, 'select seq from public.records')
  await push(A, 'older', 5)
  expect(await as(A, 'select data, seq from public.records')).toEqual([{ data: { notes: 'first' }, seq }])
  await push(A, 'newer', 20)
  const [row] = await as(A, 'select data, seq from public.records')
  expect(row.data.notes).toBe('newer')
  expect(row.seq).toBeGreaterThan(seq)
})

it('keeps accounts apart', async () => {
  await push(B, 'mine', 1)
  expect(await as(B, 'select data from public.records')).toEqual([{ data: { notes: 'mine' } }])
  await expect(as(B, `insert into public.records (user_id, kind, id, data, updated_at) values ('${A}','items','y','{}',1)`))
    .rejects.toThrow(/row-level security/)
  await as(B, 'delete from public.records')
  expect(await as(A, 'select id from public.records')).toHaveLength(1)
})

it('gives signed-out visitors nothing', async () => {
  await pg.exec('reset role; set role anon;')
  await expect(pg.query('select * from public.records')).rejects.toThrow(/permission denied/)
  await expect(pg.query(`select public.push_records('[]')`)).rejects.toThrow(/permission denied/)
})
