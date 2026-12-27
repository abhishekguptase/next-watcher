import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { useCloud } from './cloud'
import { getMeta, setMeta } from './db'
import * as anilist from './providers/anilist'
import type { Suggestion } from './providers/common'
import * as tmdb from './providers/tmdb'
import * as tvmaze from './providers/tvmaze'
import { canAdvance, isReading, unitMinutes } from './progress'
import { itemId } from './store'
import type { Item, Meta } from './types'

export interface Recommendation { meta: Meta; reason: string; score: number; /** The title in the library that led here. */ because?: string }

/** How much a title says about taste: positive for liked, negative for disliked. */
export function affinity(i: Item) {
  let w = i.rating != null ? (i.rating - 5.5) / 2.25
    : { completed: 1, again: 1.5, active: 0.8, hold: 0.1, want: 0.4, dropped: -1 }[i.status]
  if (i.favourite) w += 1
  return w
}

export function tasteProfile(items: Item[]) {
  const taste = new Map<string, number>()
  for (const i of items) {
    const w = affinity(i) / Math.sqrt(i.genres.length || 1)
    for (const g of i.genres) taste.set(g, (taste.get(g) ?? 0) + w)
  }
  return new Map([...taste].sort((a, b) => b[1] - a[1]))
}

export function rank(suggestions: Suggestion[], items: Item[], taste: Map<string, number>): Recommendation[] {
  const owned = new Set(items.map(itemId))
  const peak = Math.max(1e-6, ...[...taste.values()].map(Math.abs))
  const best = new Map<string, Recommendation>()
  for (const { meta, because } of suggestions) {
    const id = itemId(meta)
    if (owned.has(id)) continue
    const fit = meta.genres.reduce((s, g) => s + (taste.get(g) ?? 0) / peak, 0) / Math.sqrt(meta.genres.length || 1)
    const score = fit + ((meta.score ?? 6.5) - 6.5) / 3 + (because ? 0.6 : 0)
    const shared = meta.genres.filter(g => (taste.get(g) ?? 0) > 0).sort((a, b) => taste.get(b)! - taste.get(a)!).slice(0, 2)
    const reason = because ? `Because you liked ${because}`
      : shared.length ? `You enjoy ${shared.join(' and ').toLowerCase()}` : 'Highly rated'
    if (score > (best.get(id)?.score ?? -Infinity)) best.set(id, { meta, reason, score, because })
  }
  return [...best.values()].sort((a, b) => b.score - a.score)
}

export async function recommend(items: Item[]): Promise<{ results: Recommendation[]; errors: string[] }> {
  const taste = tasteProfile(items)
  const genres = [...taste].filter(([, w]) => w > 0).map(([g]) => g)
  const liked = items.filter(i => affinity(i) >= 1).sort((a, b) => affinity(b) - affinity(a))
  const ids = (f: (i: Item) => boolean) => liked.filter(f).slice(0, 4)

  const jobs = [
    anilist.suggest('ANIME', genres, ids(i => i.source === 'anilist' && i.mediaType === 'anime').map(i => i.sourceId)),
    anilist.suggest('MANGA', genres, ids(i => i.source === 'anilist' && isReading(i.mediaType)).map(i => i.sourceId)),
    tvmaze.suggest(),
    ...(tmdb.enabled() ? [tmdb.suggest(genres, ids(i => i.source === 'tmdb').slice(0, 3))] : []),
  ]
  const settled = await Promise.allSettled(jobs)
  return {
    // Ranked per source and interleaved by score, capped so one medium can't fill the page.
    results: settled.flatMap(s => (s.status === 'fulfilled' ? rank(s.value, items, taste).slice(0, 45) : []))
      .sort((a, b) => b.score - a.score),
    errors: [...new Set(settled.flatMap(s => (s.status === 'rejected' ? [(s.reason as Error).message] : [])))],
  }
}

// ---- Kept on the device, so suggestions are there the moment the app opens ----

interface Saved { results: Recommendation[]; errors: string[]; at: number; basis: number }
let loading: Promise<void> | undefined
const load = (items: Item[]) => loading ??= recommend(items)
  .then(async r => {
    const old = await getMeta<Saved>('recs')
    // With no connection at all, yesterday's suggestions beat none.
    await setMeta('recs', { ...(r.results.length || !old ? r : { ...old, errors: r.errors }), at: Date.now(), basis: items.length } satisfies Saved)
  }).finally(() => { loading = undefined })

/** Suggestions, refreshed daily or once the library has clearly grown. Leaves out what you own or turned down. */
export function useRecommendations(library: Item[] | undefined, hidden: string[] | undefined) {
  const cloud = useCloud()
  // Just logged in: wait for the library to arrive, or the first batch would know nothing about you.
  const items = library?.length || !cloud.session || cloud.lastSync || cloud.error ? library : undefined
  const saved = useLiveQuery(async () => (await getMeta<Saved>('recs')) ?? null)
  const [busy, setBusy] = useState(false)
  const refresh = async () => { if (items) { setBusy(true); try { await load(items) } finally { setBusy(false) } } }
  const stale = !!items && saved !== undefined && (!saved || Date.now() - saved.at > 86400_000 || Math.abs(items.length - saved.basis) >= 3)
  // Watches `at` too: the library can arrive from the cloud while a first batch is still loading.
  useEffect(() => { if (stale) void refresh() }, [stale, saved?.at])
  const skip = new Set([...(items ?? []).map(i => i.id), ...(hidden ?? [])])
  return {
    results: (saved?.results ?? []).filter(r => !skip.has(itemId(r.meta))), all: saved?.results ?? [],
    errors: saved?.errors ?? [], busy, refresh,
  }
}

/** Something to start or carry on with now: from your own list first, by taste, fitted to the time you have. */
export function choose(items: Item[], recs: Recommendation[], want: { minutes: number; type: string; from: 'mine' | 'new' }, taste = tasteProfile(items)) {
  const fits = (m: Meta) => (!want.type || m.mediaType === want.type) && unitMinutes(m) <= want.minutes
  if (want.from === 'new') return recs.filter(r => fits(r.meta)).map(r => ({ meta: r.meta, why: r.reason, item: undefined as Item | undefined }))
  const peak = Math.max(1e-6, ...[...taste.values()].map(Math.abs))
  const fit = (i: Item) => i.genres.reduce((s, g) => s + (taste.get(g) ?? 0) / peak, 0) / Math.sqrt(i.genres.length || 1) + ((i.score ?? 6.5) - 6.5) / 3
  return items.filter(i => fits(i) && (i.status === 'want' || ((i.status === 'active' || i.status === 'again' || i.status === 'hold') && canAdvance(i))) &&
    !(i.releaseDate && i.releaseDate > new Date().toISOString().slice(0, 10)))
    .sort((a, b) => fit(b) - fit(a))
    .map(i => ({ meta: i as Meta, item: i as Item | undefined, why: i.status === 'want' ? 'On your list' : i.status === 'hold' ? 'You put this on hold' : 'You already started it' }))
}
