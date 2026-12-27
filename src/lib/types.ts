export const MEDIA_TYPES = ['movie', 'series', 'tv', 'anime', 'manga', 'manhwa'] as const
export type MediaType = (typeof MEDIA_TYPES)[number]

/** `active` = currently watching/reading, `again` = rewatch/reread. */
export const STATUSES = ['want', 'active', 'completed', 'hold', 'dropped', 'again'] as const
export type Status = (typeof STATUSES)[number]

export type Source = 'anilist' | 'tvmaze' | 'tmdb' | 'manual'

/** What a metadata provider knows about a title. */
export interface Meta {
  source: Source
  sourceId: string
  mediaType: MediaType
  title: string
  altTitle?: string
  poster?: string
  description?: string
  year?: number
  genres: string[]
  /** Episode count of each season, in order. Absent when a title has no seasons. */
  seasons?: number[]
  /** Episodes or chapters in total; always 1 for movies, absent when unknown. */
  total?: number
  /** Minutes per movie, episode or chapter. */
  unitMinutes?: number
  finished: boolean
  /** YYYY-MM-DD */
  releaseDate?: string
  /** Public score, 0-10. */
  score?: number
  url?: string
}

/** Bookkeeping shared by every record that syncs. */
export interface Synced {
  id: string
  updatedAt: number
  deleted: boolean
  /** 1 while there are changes the cloud has not accepted yet. */
  dirty: 0 | 1
}

export interface Item extends Meta, Synced {
  status: Status
  /** Episodes or chapters finished in the current run, counted from the start. */
  progress: number
  timesCompleted: number
  /** 1-10 */
  rating?: number
  review: string
  notes: string
  favourite: boolean
  /** Weekday (0 = Sunday) new instalments come out, set by hand. */
  releaseDay?: number
  addedAt: number
  startedAt?: number
  completedAt?: number
}

export interface Collection extends Synced {
  name: string
  itemIds: string[]
  createdAt: number
}

export interface HistoryEvent extends Synced {
  itemId: string
  type: 'progress' | 'completed'
  /** Which time through this was: 0 = first watch. */
  run: number
  from: number
  to: number
  minutes: number
  at: number
}

export interface Release {
  id: string
  itemId: string
  at: number
  /** False when only the day is known. */
  timed: boolean
  label: string
}
