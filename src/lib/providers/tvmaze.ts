import type { Meta } from '../types'
import { getJson, normaliseGenres, plainText, type Suggestion } from './common'

interface Episode { season: number; number: number | null; type: string; airdate: string; airstamp: string | null }
interface Show {
  id: number; url: string; name: string; genres: string[]; status: string; type: string
  runtime: number | null; averageRuntime: number | null; premiered: string | null
  rating: { average: number | null }; network: object | null; webChannel: object | null
  image: { medium: string; original: string } | null; summary: string | null
  _embedded?: { episodes: Episode[] }
}
const API = 'https://api.tvmaze.com'
const get = <T>(path: string, signal?: AbortSignal) => getJson<T>('TVmaze', API + path, { signal })

export function fromShow(s: Show): Meta {
  const seasons = s._embedded && countSeasons(s._embedded.episodes)
  return {
    source: 'tvmaze', sourceId: String(s.id),
    mediaType: s.webChannel && !s.network ? 'series' : 'tv',
    title: s.name, poster: s.image?.medium, description: plainText(s.summary),
    year: s.premiered ? Number(s.premiered.slice(0, 4)) : undefined,
    genres: normaliseGenres(s.genres), seasons: seasons?.length ? seasons : undefined,
    total: seasons?.length ? seasons.reduce((a, b) => a + b, 0) : undefined,
    unitMinutes: s.averageRuntime ?? s.runtime ?? undefined,
    finished: s.status === 'Ended', releaseDate: s.premiered ?? undefined,
    score: s.rating.average ?? undefined, url: s.url,
  }
}

const numbered = (e: Episode) => e.type === 'regular' && e.number != null

/** Episodes per season, numbered from 1. Shows that number seasons by year keep their order. */
export function countSeasons(episodes: Episode[]) {
  const counts = new Map<number, number>()
  for (const e of episodes) if (numbered(e)) counts.set(e.season, (counts.get(e.season) ?? 0) + 1)
  return [...counts].sort(([a], [b]) => a - b).map(([, n]) => n)
}

export const search = async (term: string, signal?: AbortSignal) =>
  (await get<{ show: Show }[]>(`/search/shows?q=${encodeURIComponent(term)}`, signal))
    // AniList covers these with better data.
    .filter(r => !(r.show.type === 'Animation' && r.show.genres.includes('Anime')))
    .map(r => fromShow(r.show))

export async function details(id: string) {
  const show = await get<Show>(`/shows/${id}?embed=episodes`)
  const today = Date.now()
  return {
    meta: fromShow(show),
    upcoming: show._embedded!.episodes.filter(e => numbered(e) && e.airstamp && Date.parse(e.airstamp) > today)
      .map(e => ({ season: e.season, episode: e.number!, at: Date.parse(e.airstamp!) })),
  }
}

/** TVmaze has no "popular" endpoint; its first page is a broad set of well-known shows. */
export const suggest = async (): Promise<Suggestion[]> =>
  (await get<Show[]>('/shows?page=0')).filter(s => (s.rating.average ?? 0) >= 7.5).map(s => ({ meta: fromShow(s) }))
