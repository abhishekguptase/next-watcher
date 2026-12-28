import { expect, it } from 'vitest'
import { Store, type Write } from '../mobile/src/platform/tables'
import { makeColors } from '../mobile/src/colors'
import { dress } from '../mobile/src/look'
import { plan } from '../mobile/src/plan'
import { LOOKS, PALETTES } from '../src/lib/looks'
import type { Item } from '../src/lib/types'

const make = (save: (w: Write[]) => Promise<void> = async () => {}, rows: Write[] = []) =>
  new Store({ items: 'id' }, { load: async () => rows as { table: string; id: string; json: string }[], save })

it('starts with what was stored', async () => {
  const s = make(undefined, [{ table: 'items', id: 'a', json: '{"id":"a","n":1}' }, { table: 'gone', id: 'x', json: '{}' }])
  expect(await s.table('items').toArray()).toEqual([{ id: 'a', n: 1 }])
})

it('stores a transaction as one write, and tells listeners once', async () => {
  const saved: Write[][] = []
  const s = make(async w => { saved.push(w) }), t = s.table('items')
  let told = 0
  s.subscribe(() => told++)
  await s.transaction('rw', t, async () => { await t.put({ id: 'a', n: 1 }); await t.put({ id: 'a', n: 2 }); await t.put({ id: 'b', n: 3 }) })
  expect(saved.map(w => w.map(x => x.json))).toEqual([['{"id":"a","n":2}', '{"id":"b","n":3}']])
  expect(told).toBe(1)
})

it('puts everything back when a transaction or the disk fails', async () => {
  let full = false
  const s = make(async () => { if (full) throw new Error('disk full') }), t = s.table('items')
  await t.put({ id: 'a', n: 1 })
  await expect(s.transaction('rw', t, async () => { await t.put({ id: 'a', n: 2 }); throw new Error('no') })).rejects.toThrow('no')
  full = true
  await expect(t.bulkPut([{ id: 'a', n: 3 }, { id: 'b', n: 1 }])).rejects.toThrow('disk full')
  full = false
  expect(await t.toArray()).toEqual([{ id: 'a', n: 1 }])
  await t.put({ id: 'c', n: 1 }) // and it still works afterwards
  expect((await t.toArray()).length).toBe(2)
})

it('runs transactions one after another, so quick taps all count', async () => {
  const s = make(), t = s.table('items')
  await t.put({ id: 'a', n: 0 })
  await Promise.all(Array.from({ length: 20 }, () => s.transaction('rw', t, async () => { const r = await t.get('a'); await t.put({ id: 'a', n: r.n + 1 }) })))
  expect((await t.get('a')).n).toBe(20)
})

const item = (id: string, patch: Partial<Item> = {}) => ({ id, title: id, mediaType: 'tv', status: 'active', deleted: false, ...patch }) as Item
const release = (itemId: string, at: number, timed = true) => ({ id: `${itemId} ${at}`, itemId, at, timed, label: 'S1 E2' })
const now = +new Date(2027, 0, 10, 12, 0), day = 86400_000, midnight = (n: number) => +new Date(2027, 0, 10 + n)

it('reminds about what you are in the middle of, and movies on your list', () => {
  const items = [item('Show'), item('Later', { status: 'want' }), item('Film', { status: 'want', mediaType: 'movie' }), item('Gone', { deleted: true }), item('Left', { status: 'dropped' })]
  const out = plan(items, [...['Show', 'Later', 'Gone', 'Left'].map((x, i) => release(x, now + day + i)), release('Film', midnight(2), false)], now)
  expect(out.map(r => [r.title, r.body, r.itemId])).toEqual([['Show', 'S1 E2 is out', 'Show'], ['Film', 'Out today', 'Film']])
  expect(new Date(out[1].at).getHours()).toBe(9)
})

it('never reminds about the past, and puts one moment in one notification', () => {
  const items = ['a', 'b', 'c', 'd'].map(x => item(x))
  // Already past nine today, so a release known only by its day is no longer news.
  expect(plan(items, [release('a', now - 1), release('b', midnight(0), false)], now)).toEqual([])
  const [one, ...none] = plan(items, items.map(i => release(i.id, now + day)), now)
  expect(none).toEqual([])
  expect([one.title, one.body, one.itemId]).toEqual(['4 new releases', 'a, b, c and 1 more', undefined])
})

it('stays under the number of waiting notifications a phone allows', () => {
  const items = Array.from({ length: 90 }, (_, i) => item(`t${i}`)), out = plan(items, items.map((i, n) => release(i.id, now + (90 - n) * 60_000)), now)
  expect(out.length).toBe(50)
  expect(out[0].title).toBe('t89')
})

const light = (hex: string) => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b }
const contrast = (a: string, b: string) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + .05) / (y + .05) }

it('keeps words readable in every style, palette and mode', () => {
  const poor: string[] = []
  for (const [look] of LOOKS) for (const [palette] of PALETTES) for (const dark of [false, true]) {
    const { c } = dress(look, makeColors(palette, 330, dark), dark)
    const pairs = { 'ink on page': [c.ink, c.bg], 'ink on card': [c.ink, c.surface], 'ink on button': [c.ink, c.btn], 'quiet on page': [c.muted, c.bg], 'quiet on card': [c.muted, c.surface], 'on accent': [c.onAccent, c.accent], 'on mark': [c.onMark, c.mark], 'link on page': [c.accent, c.bg], 'link on card': [c.accent, c.surface], 'ink on warm': [c.ink, c.warm], 'ink on cool': [c.ink, c.cool], 'error on page': [c.danger, c.bg] }
    for (const [name, [a, b]] of Object.entries(pairs)) if (contrast(a, b) < 4.5) poor.push(`${look} ${palette} ${dark ? 'dark' : 'light'}: ${name} ${contrast(a, b).toFixed(2)}`)
  }
  expect(poor).toEqual([])
})
