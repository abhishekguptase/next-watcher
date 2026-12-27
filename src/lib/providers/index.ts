import { addItem } from '../store'
import type { Meta, Status } from '../types'
import * as anilist from './anilist'
import * as tmdb from './tmdb'
import * as tvmaze from './tvmaze'

export interface SearchResult { results: Meta[]; errors: string[] }

const fold = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
export function relevance(m: Pick<Meta, 'title' | 'altTitle'>, term: string) {
  const t = fold(term)
  return Math.max(...[m.title, m.altTitle].filter(x => x != null).map(x => {
    const s = fold(x)
    return s === t ? 3 : s.startsWith(t) ? 2 : s.includes(t) ? 1 : 0
  }))
}

/** Searches every source at once. One failing source doesn't hide the others. */
export async function searchAll(term: string, signal: AbortSignal): Promise<SearchResult> {
  const jobs = [
    ...(tmdb.enabled() ? [tmdb.search(term, signal)] : []),
    tvmaze.search(term, signal), anilist.search(term, signal),
  ]
  const settled = await Promise.allSettled(jobs)
  signal.throwIfAborted()
  const lists = settled.map(s => (s.status === 'fulfilled' ? s.value : []))
  const mixed: Meta[] = []
  for (let i = 0; i < Math.max(0, ...lists.map(l => l.length)); i++) for (const l of lists) if (l[i]) mixed.push(l[i])
  return {
    results: mixed.sort((a, b) => relevance(b, term) - relevance(a, term)),
    errors: settled.flatMap(s => (s.status === 'rejected' ? [(s.reason as Error).message] : [])),
  }
}

/** Search results omit runtimes and episode counts, so fetch the full record. */
export async function fullDetails(m: Pick<Meta, 'source' | 'sourceId'>): Promise<Meta | undefined> {
  if (m.source === 'tmdb') return tmdb.details(m.sourceId)
  if (m.source === 'tvmaze') return (await tvmaze.details(m.sourceId)).meta
  if (m.source === 'anilist') return (await anilist.details([m.sourceId]))[0]
}

export async function addWithDetails(meta: Meta, status: Status) {
  // AniList search results are already complete.
  const full = meta.source === 'anilist' || meta.source === 'manual'
    ? meta : await fullDetails(meta).catch(() => meta)
  return addItem(full ?? meta, status)
}
