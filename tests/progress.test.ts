import { describe, expect, it } from 'vitest'
import { absolute, canAdvance, changeProgress, changeStatus, locate, unitLabel, unitsConsumed } from '../src/lib/progress'
import type { HistoryEvent, Item, Status } from '../src/lib/types'
import { item } from './helpers'

/** Applies changes the way the store does. */
function run(start: Item, gap = 3600_000) {
  let i = start
  const h = new Map<string, HistoryEvent>()
  let now = 0
  const apply = (c: { item: Item; events: HistoryEvent[] }) => { i = c.item; c.events.forEach(e => h.set(e.id, e)); return api }
  const api = {
    to: (n: number) => apply(changeProgress(i, [...h.values()], n, now += gap)),
    status: (s: Status) => apply(changeStatus(i, [...h.values()], s, now += gap)),
    get item() { return i },
    get live() { return [...h.values()].filter(e => !e.deleted).map(e => [e.type, e.from, e.to]) },
    get minutes() { return [...h.values()].filter(e => !e.deleted).reduce((s, e) => s + e.minutes, 0) },
  }
  return api
}

describe('positions', () => {
  it('converts between absolute and season/episode', () => {
    expect(locate([3, 2], 3)).toEqual({ season: 1, episode: 3 })
    expect(locate([3, 2], 4)).toEqual({ season: 2, episode: 1 })
    expect(locate([3, 2], 7)).toEqual({ season: 2, episode: 4 })
    expect(absolute([3, 2], 2, 1)).toBe(4)
    expect(unitLabel(item(), 4)).toBe('S2 E1')
    expect(unitLabel(item({ mediaType: 'manhwa', seasons: undefined }), 143)).toBe('Chapter 143')
  })
  it('lets ongoing manga run past a known total', () => {
    expect(canAdvance(item({ progress: 5 }))).toBe(false)
    expect(canAdvance(item({ mediaType: 'manga', finished: false, progress: 5 }))).toBe(true)
  })
})

describe('progress', () => {
  it('starts, completes and clamps', () => {
    const r = run(item()).to(2)
    expect(r.item.status).toBe('active')
    r.to(99)
    expect(r.item).toMatchObject({ status: 'completed', progress: 5, timesCompleted: 1 })
    expect(r.live).toEqual([['progress', 0, 2], ['progress', 2, 5], ['completed', 5, 5]])
    expect(r.minutes).toBe(250)
  })
  it('withdraws history when corrected backwards', () => {
    const r = run(item()).to(2).to(5).to(3)
    expect(r.item).toMatchObject({ status: 'active', progress: 3, timesCompleted: 0, completedAt: undefined })
    expect(r.live).toEqual([['progress', 0, 2], ['progress', 2, 3]])
    expect(r.minutes).toBe(150)
  })
  it('merges edits made moments apart', () => {
    const r = run(item(), 1000).to(1).to(4)
    expect(r.live).toEqual([['progress', 0, 4]])
    expect(r.minutes).toBe(200)
    expect(r.to(1).live).toEqual([['progress', 0, 1]])
  })
  it('does not complete a show that is still airing', () => {
    expect(run(item({ finished: false })).to(5).item.status).toBe('active')
  })
  it('counts rewatches separately', () => {
    const r = run(item()).to(5).status('again')
    expect(r.item).toMatchObject({ progress: 0, timesCompleted: 1 })
    r.to(2)
    expect(unitsConsumed(r.item)).toBe(7)
    r.to(0)
    expect(r.live).toHaveLength(2) // first run untouched
    r.to(5)
    expect(r.item).toMatchObject({ status: 'completed', timesCompleted: 2 })
    expect(unitsConsumed(r.item)).toBe(10)
  })
  it('resumes a completed show when a new season arrives', () => {
    const r = run(item()).to(5)
    const more = run({ ...r.item, seasons: [3, 2, 4], total: 9 }).to(6)
    expect(more.item).toMatchObject({ status: 'active', timesCompleted: 0 })
    expect(unitsConsumed(more.item)).toBe(6)
  })
})

describe('status', () => {
  const movie = () => item({ mediaType: 'movie', seasons: undefined, total: 1, unitMinutes: 120 })
  it('logs a movie once, and undoes it', () => {
    const r = run(movie()).status('completed')
    expect(r.live).toEqual([['completed', 0, 1]])
    expect(r.minutes).toBe(120)
    r.status('want')
    expect(r.live).toEqual([])
    expect(r.item).toMatchObject({ progress: 0, timesCompleted: 0 })
  })
  it('completes with an unknown total', () => {
    const r = run(item({ mediaType: 'manga', total: undefined, seasons: undefined })).to(40).status('completed')
    expect(r.item).toMatchObject({ status: 'completed', progress: 40, timesCompleted: 1 })
    expect(unitsConsumed(r.item)).toBe(40)
  })
  it('completes an airing show on request', () => {
    const r = run(item({ finished: false })).to(1).status('completed')
    expect(r.item).toMatchObject({ status: 'completed', progress: 5, timesCompleted: 1 })
    expect(r.minutes).toBe(250)
  })
  it('keeps progress on hold and drop', () => {
    expect(run(item()).to(2).status('dropped').item).toMatchObject({ status: 'dropped', progress: 2 })
  })
})
