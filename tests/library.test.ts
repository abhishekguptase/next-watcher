import 'fake-indexeddb/auto'
import { expect, it } from 'vitest'
import { countSeasons } from '../src/lib/providers/tvmaze'
import { fromMovie } from '../src/lib/providers/tmdb'
import { relevance } from '../src/lib/providers'
import { choose, rank, tasteProfile } from '../src/lib/recommend'
import { localReleases } from '../src/lib/releases'
import { dashboard, heatmap, memory, streaks } from '../src/lib/stats'
import type { HistoryEvent } from '../src/lib/types'
import { item, meta } from './helpers'

it('counts seasons without specials, including year-numbered ones', () => {
  const ep = (season: number, number: number | null, type = 'regular') => ({ season, number, type, airdate: '', airstamp: null })
  expect(countSeasons([ep(2021, 1), ep(2020, 1), ep(2020, 2), ep(2020, null, 'insignificant_special')])).toEqual([2, 1])
})

it('reads a TMDB movie', () => {
  expect(fromMovie({ id: 27205, title: 'Inception', original_title: 'Inception', overview: 'Dreams.', release_date: '2010-07-15',
    poster_path: '/p.jpg', vote_average: 8.4, genre_ids: [28, 878] })).toMatchObject({
    mediaType: 'movie', total: 1, year: 2010, genres: ['Action', 'Sci-Fi'], poster: 'https://image.tmdb.org/t/p/w342/p.jpg' })
})

it('puts exact title matches first', () => {
  expect(relevance({ title: 'ONE PIECE' }, 'one piece')).toBeGreaterThan(relevance({ title: 'One Piece Film' }, 'one piece'))
})

it('recommends by taste and skips what is already in the library', () => {
  const lib = [item({ rating: 10, genres: ['Mystery'] }), item({ sourceId: '2', rating: 1, genres: ['Romance'] })]
  const out = rank([
    { meta: meta({ sourceId: '1' }) },
    { meta: meta({ sourceId: '3', genres: ['Romance'], score: 8 }) },
    { meta: meta({ sourceId: '4', genres: ['Mystery'], score: 8 }) },
  ], lib, tasteProfile(lib))
  expect(out.map(r => r.meta.sourceId)).toEqual(['4', '3'])
  expect(out[0].reason).toBe('You enjoy mystery')
})

it('repeats a weekly release day and dates movies', () => {
  const from = new Date(2027, 0, 1).getTime(), until = new Date(2027, 0, 29).getTime() // from a Friday
  const out = localReleases([
    item({ mediaType: 'manhwa', releaseDay: 3 }), item({ id: 'd', status: 'dropped', releaseDay: 3 }),
    item({ id: 'm', mediaType: 'movie', releaseDate: '2027-01-15' }),
  ], from, until)
  expect(out.filter(r => r.itemId === 'a').map(r => new Date(r.at).getDate())).toEqual([6, 13, 20, 27])
  expect(out.filter(r => r.itemId === 'm').map(r => new Date(r.at).getDate())).toEqual([15])
  expect(out).toHaveLength(5)
})

const event = (at: number, p: Partial<HistoryEvent> = {}): HistoryEvent =>
  ({ id: String(at), itemId: 'a', type: 'progress', run: 0, from: 0, to: 6, minutes: 300, at, updatedAt: 0, deleted: false, dirty: 0, ...p })
const on = (y: number, m: number, d: number) => new Date(y, m, d, 20).getTime()

it('adds up a dashboard for a year, a week and all time', () => {
  const now = on(2026, 5, 10)
  const lib = [
    item({ status: 'completed', timesCompleted: 2, progress: 5, rating: 8 }),
    item({ id: 'b', mediaType: 'manga', status: 'active', progress: 10, total: undefined, unitMinutes: undefined, rating: 6 }),
  ]
  const events = [event(on(2026, 2, 5)), event(on(2026, 5, 9), { itemId: 'b', minutes: 60 }), event(on(2025, 2, 1), { minutes: 120 }),
    event(on(2025, 8, 1), { minutes: 999 }), event(on(2026, 2, 6), { type: 'completed', minutes: 0 }), event(on(2026, 5, 9), { itemId: 'gone' })]
  const year = dashboard(lib, events, '2026', now)
  expect(year).toMatchObject({ totals: { watch: 300, read: 60, finished: 1, days: 3 }, before: { watch: 120, finished: 0 }, average: 7 })
  expect(year.slots).toHaveLength(12)
  expect(year.slots[2]).toMatchObject({ watch: 5, read: 0 })
  expect(year.top.map(t => t.item.id)).toEqual(['a', 'b'])
  const week = dashboard(lib, events, '7', now)
  expect(week.totals).toMatchObject({ watch: 0, read: 60 })
  expect(week.slots.map(s => s.read)).toEqual([0, 0, 0, 0, 0, 1, 0])
  // 2 x 5 episodes of 50 minutes and 10 chapters of 8
  expect(dashboard(lib, events, 'all', now)).toMatchObject({ totals: { watch: 500, read: 80, finished: 2 }, before: undefined })
})

it('counts streaks, letting today be unfinished', () => {
  const days = (...d: number[]) => d.map(n => event(on(2026, 5, n)))
  expect(streaks(days(9, 8, 7, 3, 2, 1, 1), on(2026, 5, 10))).toEqual({ current: 3, best: 3 })
  expect(streaks(days(8, 4, 3, 2, 1), on(2026, 5, 10))).toEqual({ current: 0, best: 4 })
  expect(streaks([], on(2026, 5, 10))).toEqual({ current: 0, best: 0 })
})

it('lays out a year of days in whole weeks ending today', () => {
  const now = on(2026, 5, 10), weeks = heatmap([event(now)], now) // a Wednesday
  expect(weeks).toHaveLength(53)
  expect(weeks.slice(0, -1).every(w => w.length === 7)).toBe(true)
  expect(weeks[52].map(d => d.minutes)).toEqual([0, 0, 300])
})

it('remembers what you finished on this day', () => {
  const done = (y: number, m: number, d: number) => event(on(y, m, d), { type: 'completed' })
  expect(memory([item()], [done(2026, 5, 1), done(2024, 5, 10)], on(2026, 5, 10))?.when).toBe('2 years ago today')
  expect(memory([item()], [done(2026, 5, 1)], on(2026, 5, 10))).toBeUndefined()
})

it('picks from your own list by the time you have', () => {
  const lib = [item({ rating: 10, status: 'completed', genres: ['Mystery'] }), item({ id: 'b', genres: ['Romance'], unitMinutes: 20 }),
    item({ id: 'c', genres: ['Mystery'], unitMinutes: 25 }), item({ id: 'd', unitMinutes: 120 }), item({ id: 'e', status: 'dropped', unitMinutes: 20 })]
  expect(choose(lib, [], { minutes: 30, type: '', from: 'mine' }).map(c => c.item!.id)).toEqual(['c', 'b'])
  expect(choose(lib, [], { minutes: 999, type: 'movie', from: 'mine' })).toEqual([])
})
