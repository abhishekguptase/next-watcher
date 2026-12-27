import { isReading, locate, unitLabel } from './progress'
import { MEDIA_TYPES, type HistoryEvent, type Item, type MediaType, type Status } from './types'

export const TYPE_LABEL: Record<MediaType, string> = {
  movie: 'Movie', series: 'Web series', tv: 'TV show', anime: 'Anime', manga: 'Manga', manhwa: 'Manhwa',
}
export const TYPE_PLURAL: Record<MediaType, string> = {
  movie: 'Movies', series: 'Web series', tv: 'TV shows', anime: 'Anime', manga: 'Manga', manhwa: 'Manhwa',
}

export function statusLabel(s: Status, type?: MediaType) {
  const pick = (watch: string, read: string, both: string) => (!type ? both : isReading(type) ? read : watch)
  switch (s) {
    case 'want': return pick('Want to watch', 'Want to read', 'Want to watch/read')
    case 'active': return pick('Watching', 'Reading', 'In progress')
    case 'completed': return 'Completed'
    case 'hold': return 'On hold'
    case 'dropped': return 'Dropped'
    case 'again': return pick('Rewatching', 'Rereading', 'Rewatching/rereading')
  }
}

export function positionLabel(i: Item) {
  if (i.mediaType === 'movie') return statusLabel(i.status, i.mediaType)
  if (i.status === 'completed') return 'Completed'
  if (!i.progress) return statusLabel(i.status, i.mediaType)
  return unitLabel(i, i.progress)
}

export function leftLabel(i: Item) {
  if (i.total == null) return isReading(i.mediaType) ? 'Ongoing' : 'Episode count unknown'
  const n = i.total - i.progress
  if (n <= 0) return 'Caught up'
  const unit = isReading(i.mediaType) ? 'chapter' : 'episode'
  return `${n} ${unit}${n === 1 ? '' : 's'} left`
}

/** Label for a history entry's range, such as "Chapters 4 to 9". */
export function rangeLabel(i: Item, from: number, to: number) {
  if (to - from <= 1) return unitLabel(i, to)
  if (isReading(i.mediaType)) return `Chapters ${from + 1} to ${to}`
  return locate(i.seasons, to).season
    ? `${unitLabel(i, from + 1)} to ${unitLabel(i, to)}` : `Episodes ${from + 1} to ${to}`
}

/** What a history entry says happened, such as "S2 E4 watched". */
export function eventLabel(e: HistoryEvent, i: Item) {
  if (e.type === 'completed') {
    const verb = i.mediaType === 'movie' ? 'Watched' : 'Finished'
    return e.run ? `${verb} again` : verb
  }
  return `${rangeLabel(i, e.from, e.to)} ${isReading(i.mediaType) ? 'read' : 'watched'}`
}

export function duration(minutes: number) {
  const h = Math.round(minutes / 60)
  if (minutes < 60) return `${Math.round(minutes)} min`
  if (h < 100) return `${h} hr`
  const days = Math.floor(h / 24)
  return days < 10 ? `${days} days ${h % 24} hr` : `${days} days`
}

export const dayKey = (t: number) => {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
/** For dates in the coming week, where the weekday alone is enough. */
export function soonLabel(t: number) {
  const s = dayLabel(t)
  return s === 'Today' || s === 'Tomorrow' ? s.toLowerCase() : `on ${new Date(t).toLocaleDateString(undefined, { weekday: 'long' })}`
}
/** For tight spaces: "Today", "Yesterday" or "Dec 22". */
export function shortDay(t: number) {
  const s = dayLabel(t)
  return s === 'Today' || s === 'Yesterday' ? s.toLowerCase() : new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}
export function dayLabel(t: number) {
  const days = Math.round((new Date(t).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 86400_000)
  if (days === 0) return 'Today'
  if (days === 1) return 'Tomorrow'
  if (days === -1) return 'Yesterday'
  const d = new Date(t)
  return d.toLocaleDateString(undefined, {
    weekday: 'long', day: 'numeric', month: 'long',
    ...(d.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }),
  })
}
/** "2 movies, 1 anime" */
export const kinds = (items: Pick<Item, 'mediaType'>[]) => MEDIA_TYPES.flatMap(t => {
  const n = items.filter(i => i.mediaType === t).length
  const word = n === 1 ? TYPE_LABEL[t] : TYPE_PLURAL[t]
  return n ? `${n} ${/^TV/.test(word) ? word : word.toLowerCase()}` : []
}).join(', ')
