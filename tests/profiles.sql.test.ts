import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { readFileSync } from 'node:fs'
import { beforeAll, expect, it } from 'vitest'

const id = (n: number) => `00000000-0000-0000-0000-00000000000${n}`
let pg: PGlite
const as = async (user: string | null, sql: string, params: unknown[] = []) => {
  await pg.exec(`reset role; set request.uid = '${user ?? ''}'; set role ${user ? 'authenticated' : 'anon'};`)
  return (await pg.query<Record<string, any>>(sql, params)).rows
}
const join = async (n: number, email: string, data: object = {}) => {
  await pg.exec('reset role')
  await pg.query(`insert into auth.users values ($1, $2, extensions.crypt('right-password', extensions.gen_salt('bf', 4)), $3)`, [id(n), email, data])
  return (await as(id(n), 'select * from public.profiles'))[0]
}
const signIn = async (name: string, password: string) =>
  (await as(null, 'select public.email_for_sign_in($1, $2) as email', [name, password]))[0].email

beforeAll(async () => {
  pg = new PGlite({ extensions: { pgcrypto } })
  await pg.exec(`
    create role anon; create role authenticated; create schema auth; create schema extensions; create extension pgcrypto with schema extensions;
    create table auth.users (id uuid primary key, email text, encrypted_password text, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid'), '')::uuid $$;
    grant usage on schema auth to authenticated, anon; set request.uid = '';
    insert into auth.users values ('${id(1)}', 'early.bird+tag@example.com', extensions.crypt('right-password', extensions.gen_salt('bf', 4)), null);`)
  const sql = readFileSync('supabase/migrations/0002_profiles.sql', 'utf8')
  await pg.exec(sql)
  await pg.exec(sql) // safe to run twice
}, 60_000)

it('gives accounts a username, even when the one they asked for is taken or odd', async () => {
  expect((await as(id(1), 'select username from public.profiles'))[0].username).toBe('early.birdtag')
  expect(await join(2, 'a@example.com', { username: 'Reader', name: 'Sam' })).toMatchObject({ username: 'reader', data: { name: 'Sam' } })
  expect((await join(3, 'b@example.com', { username: 'reader' })).username).toMatch(/^reader\d{6}$/)
  expect((await join(4, '日@example.com')).username).toMatch(/^user\d{6}$/)
})

it('gives the email only for the right password', async () => {
  expect(await signIn(' READER ', 'right-password')).toBe('a@example.com')
  expect(await signIn('reader', 'wrong')).toBeNull()
  expect(await signIn('nobody', 'right-password')).toBeNull()
})

it('stops guessing after ten tries, for that username only', async () => {
  for (let i = 0; i < 10; i++) await signIn('early.birdtag', 'wrong')
  await expect(signIn('early.birdtag', 'right-password')).rejects.toThrow(/too many attempts/)
  expect(await signIn('reader', 'right-password')).toBe('a@example.com')
  await pg.exec(`reset role; update public.sign_in_attempts set at = now() - interval '16 minutes'`)
  expect(await signIn('early.birdtag', 'right-password')).toBe('early.bird+tag@example.com')
})

it('lets people change their own username, but not to a taken or invalid one', async () => {
  const rename = (to: string) => as(id(2), 'update public.profiles set username = $1 returning username', [to])
  expect(await rename('night.reader')).toEqual([{ username: 'night.reader' }])
  await expect(rename('early.birdtag')).rejects.toThrow(/unique/)
  await expect(rename('Has Spaces')).rejects.toThrow(/check/)
  expect(await signIn('night.reader', 'right-password')).toBe('a@example.com')
  const free = async (user: string | null, name: string) => (await as(user, 'select public.username_available($1) as ok', [name]))[0].ok
  expect([await free(null, 'night.reader'), await free(id(2), 'night.reader'), await free(null, 'reader')]).toEqual([false, true, true])
})

it('keeps profiles private', async () => {
  expect(await as(id(2), 'select user_id from public.profiles')).toEqual([{ user_id: id(2) }])
  await as(id(2), `update public.profiles set data = '{"name":"x"}' where user_id = $1`, [id(1)])
  expect((await as(id(1), 'select data from public.profiles'))[0].data).toEqual({})
  for (const sql of ['select * from public.profiles', 'select * from public.sign_in_attempts', `select public.free_username('x')`])
    await expect(as(null, sql)).rejects.toThrow(/permission denied/)
  await expect(as(id(2), 'delete from public.profiles')).rejects.toThrow(/permission denied/)
  await expect(as(id(2), 'select * from public.sign_in_attempts')).rejects.toThrow(/permission denied/)
})
