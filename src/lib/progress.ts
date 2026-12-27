import type { HistoryEvent, Item, MediaType, Meta, Status } from './types'

export const isReading = (t: MediaType) => t === 'manga' || t === 'manhwa'

const DEFAULT_MINUTES: Record<MediaType, number> = {
  movie: 110, series: 45, tv: 45, anime: 24, manga: 8, manhwa: 8,
}
export const unitMinutes = (m: Pick<Meta, 'unitMinutes' | 'mediaType'>) =>
  m.unitMinutes || DEFAULT_MINUTES[m.mediaType]

/** Turns an absolute episode number into season + episode. */
export function locate(seasons: number[] | undefined, n: number) {
  if (!seasons?.length) return { season: undefined, episode: n }
  let left = n
  for (let i = 0; i < seasons.length; i++) {
    if (left <= seasons[i] || i === seasons.length - 1) return { season: i + 1, episode: left }
    left -= seasons[i]
  }
  return { season: undefined, episode: n }
}

export function absolute(seasons: number[] | undefined, season: number, episode: number) {
  return (seasons ?? []).slice(0, season - 1).reduce((a, b) => a + b, 0) + episode
}

type Positioned = Pick<Meta, 'mediaType' | 'seasons'>

/** "S2 E5", "Episode 5" or "Chapter 143". */
export function unitLabel(item: Positioned, n: number) {
  if (item.mediaType === 'movie') return 'Movie'
  if (isReading(item.mediaType)) return `Chapter ${n}`
  const { season, episode } = locate(item.seasons, n)
  return season ? `S${season} E${episode}` : `Episode ${episode}`
}

export const canAdvance = (i: Pick<Item, 'total' | 'progress' | 'mediaType' | 'finished'>) =>
  i.total == null || i.progress < i.total || (isReading(i.mediaType) && !i.finished)

/** Fraction finished, or undefined when the total is unknown. */
export const fraction = (i: Pick<Item, 'total' | 'progress'>) =>
  i.total ? Math.min(1, i.progress / i.total) : undefined

export interface Change {
  item: Item
  /** History entries to write; an entry with `deleted` set is being withdrawn. */
  events: HistoryEvent[]
}

const newEvent = (
  item: Item, type: HistoryEvent['type'], run: number, from: number, to: number, at: number,
): HistoryEvent => ({
  id: crypto.randomUUID(), itemId: item.id, type, run, from, to,
  minutes: (to - from) * unitMinutes(item), at, updatedAt: at, deleted: false, dirty: 1,
})

/** Moving backwards is a correction, so history past the new position is withdrawn. */
function trim(item: Item, history: HistoryEvent[], run: number, to: number): HistoryEvent[] {
  return history
    .filter(e => !e.deleted && e.itemId === item.id && e.run === run && e.to > to)
    .map(e => e.type === 'completed' || e.from >= to
      ? { ...e, deleted: true }
      : { ...e, to, minutes: (to - e.from) * unitMinutes(item) })
}

const inProgress = (times: number): Status => (times > 0 ? 'again' : 'active')

function complete(item: Item, run: number, from: number, now: number): Change {
  const movie = item.mediaType === 'movie'
  return {
    item: { ...item, status: 'completed', timesCompleted: run + 1, completedAt: now },
    events: [newEvent(item, 'completed', run, movie ? from : item.progress, item.progress, now)],
  }
}

/** Edits this close together are one sitting, such as picking a season and then an episode. */
const SAME_EDIT = 2 * 60_000

export function changeProgress(item: Item, history: HistoryEvent[], target: number, now: number): Change {
  const capped = item.total != null && (item.finished || item.mediaType === 'movie')
  const to = Math.max(0, Math.min(Math.floor(target) || 0, capped ? item.total! : Infinity))
  const from = item.progress
  if (to === from) return { item, events: [] }

  const next: Item = { ...item, progress: to }
  let run = item.timesCompleted
  if (item.status === 'completed') {
    run = next.timesCompleted = Math.max(0, run - 1)
    next.status = inProgress(run)
    next.completedAt = undefined
  } else if (to > from) {
    next.status = inProgress(run)
  }
  if (to < from) return { item: next, events: trim(item, history, run, to) }

  next.startedAt ??= now
  const recent = history.find(e => !e.deleted && e.itemId === item.id && e.type === 'progress' &&
    e.run === run && e.to === from && now - e.at < SAME_EDIT)
  const events = item.mediaType === 'movie' ? []
    : recent ? [{ ...recent, to, at: now, minutes: (to - recent.from) * unitMinutes(item) }]
      : [newEvent(item, 'progress', run, from, to, now)]
  // An airing show can run out of listed episodes without being over.
  const over = item.finished || item.mediaType === 'anime' || item.mediaType === 'movie'
  if (item.total != null && to >= item.total && over) {
    const done = complete(next, run, from, now)
    return { item: done.item, events: [...events, ...done.events] }
  }
  return { item: next, events }
}

export function changeStatus(item: Item, history: HistoryEvent[], status: Status, now: number): Change {
  if (status === item.status) return { item, events: [] }

  if (status === 'completed') {
    const target = Math.max(item.total ?? item.progress, item.progress)
    const moved = changeProgress(item, history, target, now)
    if (moved.item.status === 'completed') return moved
    const done = complete(moved.item, moved.item.timesCompleted, item.progress, now)
    return { item: done.item, events: [...moved.events, ...done.events] }
  }

  if (status === 'again') {
    return {
      item: { ...item, status, progress: 0, timesCompleted: Math.max(1, item.timesCompleted) },
      events: [],
    }
  }

  if (item.status === 'completed') {
    const run = Math.max(0, item.timesCompleted - 1)
    const movie = item.mediaType === 'movie'
    return {
      item: { ...item, status, timesCompleted: run, completedAt: undefined, progress: movie ? 0 : item.progress },
      events: history
        .filter(e => !e.deleted && e.itemId === item.id && e.run === run && e.type === 'completed')
        .map(e => ({ ...e, deleted: true })),
    }
  }
  return { item: { ...item, status }, events: [] }
}

/** Episodes/chapters consumed across every run. */
export function unitsConsumed(i: Item) {
  if (i.status === 'completed') return i.timesCompleted * i.progress
  return i.timesCompleted * (i.total ?? 0) + i.progress
}
