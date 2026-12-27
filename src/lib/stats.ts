import { dayKey } from './labels'
import { isReading, unitMinutes, unitsConsumed } from './progress'
import { MEDIA_TYPES, STATUSES, type HistoryEvent, type Item } from './types'

export interface Bar { label: string; value: number }
/** One step along a chart's time axis, in hours. */
export interface Slot { label: string; full: string; watch: number; read: number }
/** Days back from today, a calendar year, or everything. */
export type Range = '7' | '30' | 'all' | `${number}`

const startOfDay = (t: number) => new Date(t).setHours(0, 0, 0, 0)
export const addDays = (t: number, n: number) => { const d = new Date(t); d.setDate(d.getDate() + n); return +d }
const month = (y: number, m: number, how: 'short' | 'long') => new Date(y, m).toLocaleDateString(undefined, { month: how })

/** The period itself, and the stretch before it that is fair to compare with. */
function period(range: Range, now: number) {
  const tomorrow = addDays(startOfDay(now), 1)
  if (range === 'all') return { from: -Infinity, until: Infinity }
  if (range === '7' || range === '30') {
    const from = addDays(tomorrow, -range)
    return { from, until: tomorrow, before: { from: addDays(from, -range), until: from } }
  }
  const y = Number(range), d = new Date(now), current = y === d.getFullYear()
  return {
    from: +new Date(y, 0, 1), until: +new Date(y + 1, 0, 1),
    // This year so far is compared with last year up to the same date.
    before: { from: +new Date(y - 1, 0, 1), until: current ? +new Date(y - 1, d.getMonth(), d.getDate() + 1) : +new Date(y, 0, 1) },
  }
}

export function streaks(events: HistoryEvent[], now: number) {
  const days = new Set(events.map(e => dayKey(e.at)))
  let current = 0
  // Today still counts as unbroken until it is over.
  let day = startOfDay(now)
  if (!days.has(dayKey(day))) day = addDays(day, -1)
  while (days.has(dayKey(day))) { current++; day = addDays(day, -1) }
  let best = 0
  for (const e of days) {
    let t = +new Date(`${e}T00:00`), n = 1
    if (days.has(dayKey(addDays(t, -1)))) continue
    while (days.has(dayKey(t = addDays(t, 1)))) n++
    best = Math.max(best, n)
  }
  return { current, best }
}

export const finishedIn = (events: HistoryEvent[], year: number) =>
  events.filter(e => e.type === 'completed' && new Date(e.at).getFullYear() === year).length

export function dashboard(items: Item[], all: HistoryEvent[], range: Range, now: number) {
  const byId = new Map(items.map(i => [i.id, i]))
  const events = all.filter(e => byId.has(e.itemId))
  const { from, until, before } = period(range, now)
  const within = (a: number, b: number) => events.filter(e => e.at >= a && e.at < b)
  const here = within(from, until)
  const reads = (e: HistoryEvent) => isReading(byId.get(e.itemId)!.mediaType)

  const minutes = new Map<string, number>()
  // All time counts every title's progress, including what was finished before it was added here.
  if (range === 'all') for (const i of items) minutes.set(i.id, unitsConsumed(i) * unitMinutes(i))
  else for (const e of here) minutes.set(e.itemId, (minutes.get(e.itemId) ?? 0) + e.minutes)

  const sum = (list: HistoryEvent[]) => {
    const t = { watch: 0, read: 0, finished: 0, days: new Set(list.map(e => dayKey(e.at))).size }
    for (const e of list) { t[reads(e) ? 'read' : 'watch'] += e.minutes; if (e.type === 'completed') t.finished++ }
    return t
  }
  const totals = sum(here)
  if (range === 'all') {
    totals.watch = totals.read = totals.finished = 0
    for (const i of items) { totals[isReading(i.mediaType) ? 'read' : 'watch'] += minutes.get(i.id)!; totals.finished += i.timesCompleted }
  }

  // Days for short ranges, months for a year, years for everything.
  const slots: Slot[] = [], at = new Map<string, Slot>()
  const slot = (key: string, label: string, full: string) => { const s = { label, full, watch: 0, read: 0 }; slots.push(s); at.set(key, s) }
  let keyOf = dayKey
  if (range === '7' || range === '30') for (let t = from; t < until; t = addDays(t, 1)) {
    const d = new Date(t)
    slot(dayKey(t), range === '7' ? d.toLocaleDateString(undefined, { weekday: 'short' }) : String(d.getDate()),
      d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }))
  } else if (range === 'all') {
    keyOf = t => String(new Date(t).getFullYear())
    const thisYear = new Date(now).getFullYear(), first = Math.min(thisYear, ...events.map(e => new Date(e.at).getFullYear()))
    for (let y = first; y <= thisYear; y++) slot(String(y), String(y), String(y))
  } else {
    keyOf = t => String(new Date(t).getMonth())
    for (let m = 0; m < 12; m++) slot(String(m), month(Number(range), m, 'short'), `${month(Number(range), m, 'long')} ${range}`)
  }
  for (const e of here) { const s = at.get(keyOf(e.at)); if (s) s[reads(e) ? 'read' : 'watch'] += e.minutes / 60 }

  const genres = new Map<string, number>()
  for (const [id, m] of minutes) for (const g of byId.get(id)!.genres) genres.set(g, (genres.get(g) ?? 0) + m / 60)
  const weekdays = Array.from({ length: 7 }, (_, n) => ({ // Monday first
    label: new Date(2024, 0, n + 1).toLocaleDateString(undefined, { weekday: 'short' }), value: 0 }))
  for (const e of here) weekdays[(new Date(e.at).getDay() + 6) % 7].value += e.minutes / 60

  const ratings = Array.from({ length: 10 }, (_, i) => ({ label: String(i + 1), value: 0 }))
  const rated = items.filter(i => i.rating)
  for (const i of rated) ratings[i.rating! - 1].value++
  const both = rated.filter(i => i.score)
  return {
    totals, before: before && sum(within(before.from, before.until)), slots, weekdays, ratings, rated: rated.length,
    average: rated.length ? rated.reduce((s, i) => s + i.rating!, 0) / rated.length : undefined,
    /** How far above or below the public score this person tends to rate. */
    versus: both.length >= 3 ? both.reduce((s, i) => s + i.rating! - i.score!, 0) / both.length : undefined,
    genres: [...genres].map(([label, value]) => ({ label, value })).filter(g => g.value > 0).sort((a, b) => b.value - a.value).slice(0, 8),
    types: MEDIA_TYPES.map(type => ({ type, value: items.filter(i => i.mediaType === type).reduce((s, i) => s + (minutes.get(i.id) ?? 0) / 60, 0) })),
    statuses: STATUSES.map(status => ({ status, value: items.filter(i => i.status === status).length })),
    top: [...minutes].filter(([, m]) => m > 0).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, m]) => ({ item: byId.get(id)!, minutes: m })),
  }
}

/** Minutes per day over the last 53 weeks, in columns that start on Monday. */
export function heatmap(events: HistoryEvent[], now: number) {
  const byDay = new Map<string, number>()
  for (const e of events) byDay.set(dayKey(e.at), (byDay.get(dayKey(e.at)) ?? 0) + e.minutes)
  const today = startOfDay(now)
  const first = addDays(today, -52 * 7 - (new Date(today).getDay() + 6) % 7)
  const weeks: { at: number; minutes: number }[][] = []
  for (let t = first; t <= today; t = addDays(t, 1)) {
    if ((new Date(t).getDay() + 6) % 7 === 0) weeks.push([])
    weeks[weeks.length - 1].push({ at: t, minutes: byDay.get(dayKey(t)) ?? 0 })
  }
  return weeks
}

/** Something finished around this date in an earlier year, or a month ago. */
export function memory(items: Item[], events: HistoryEvent[], now: number) {
  const byId = new Map(items.map(i => [i.id, i])), today = new Date(now)
  const done = events.filter(e => e.type === 'completed' && byId.has(e.itemId))
  for (let n = 1; n <= 10; n++) {
    const e = done.find(x => dayKey(x.at) === dayKey(+new Date(today.getFullYear() - n, today.getMonth(), today.getDate())))
    if (e) return { item: byId.get(e.itemId)!, when: n === 1 ? 'A year ago today' : `${n} years ago today`, at: e.at }
  }
  const from = addDays(startOfDay(now), -31), e = done.find(x => x.at >= from && x.at < addDays(from, 4))
  return e && { item: byId.get(e.itemId)!, when: 'About a month ago', at: e.at }
}

export interface Milestone { name: string; about: string; now: number; need: number }
export function milestones(items: Item[], events: HistoryEvent[], now: number): Milestone[] {
  const finished = items.filter(i => i.timesCompleted > 0).length
  const hours = Math.floor(items.reduce((s, i) => s + unitsConsumed(i) * unitMinutes(i), 0) / 60)
  const step = (value: number, steps: number[]) => steps.find(s => value < s) ?? steps[steps.length - 1]
  const f = step(finished, [10, 25, 50, 100, 250, 500]), h = step(hours, [24, 100, 250, 500, 1000, 2500])
  return [
    { name: 'Finisher', about: `Finish ${f} titles`, now: finished, need: f },
    { name: 'Deep end', about: `Spend ${h} hours`, now: hours, need: h },
    { name: 'On a roll', about: 'Watch or read 7 days running', now: streaks(events, now).best, need: 7 },
    { name: 'All-rounder', about: 'Finish one of every kind', now: new Set(items.filter(i => i.timesCompleted > 0).map(i => i.mediaType)).size, need: MEDIA_TYPES.length },
    { name: 'Critic', about: 'Review 10 titles', now: items.filter(i => i.review.trim()).length, need: 10 },
    { name: 'Once more', about: 'Finish something twice', now: Math.max(0, ...items.map(i => i.timesCompleted)), need: 2 },
  ]
}
