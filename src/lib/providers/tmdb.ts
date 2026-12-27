import { tmdbKey } from '../settings'
import type { Meta } from '../types'
import { getJson, normaliseGenres, type Suggestion } from './common'

interface Movie {
  id: number; title: string; original_title: string; overview: string; release_date?: string
  poster_path: string | null; vote_average: number; genre_ids?: number[]
  genres?: { id: number; name: string }[]; runtime?: number | null; status?: string
}
const GENRES: Record<number, string> = {
  28: 'Action', 12: 'Adventure', 16: 'Animation', 35: 'Comedy', 80: 'Crime', 99: 'Documentary', 18: 'Drama',
  10751: 'Family', 14: 'Fantasy', 36: 'History', 27: 'Horror', 10402: 'Music', 9648: 'Mystery', 10749: 'Romance',
  878: 'Sci-Fi', 10770: 'TV Movie', 53: 'Thriller', 10752: 'War', 37: 'Western',
}

export const enabled = () => !!tmdbKey()

function get<T>(path: string, params: Record<string, string> = {}, signal?: AbortSignal) {
  const key = tmdbKey()
  const token = key.startsWith('eyJ') // v4 read token rather than a v3 key
  const q = new URLSearchParams({ ...params, ...(!token && { api_key: key }) })
  return getJson<T>('TMDB', `https://api.themoviedb.org/3${path}?${q}`,
    { signal, headers: token ? { Authorization: `Bearer ${key}` } : {} })
}

export function fromMovie(m: Movie): Meta {
  return {
    source: 'tmdb', sourceId: String(m.id), mediaType: 'movie', title: m.title,
    altTitle: m.original_title !== m.title ? m.original_title : undefined,
    poster: m.poster_path ? `https://image.tmdb.org/t/p/w342${m.poster_path}` : undefined,
    description: m.overview || undefined,
    year: m.release_date ? Number(m.release_date.slice(0, 4)) : undefined,
    genres: normaliseGenres(m.genres?.map(g => g.name) ?? (m.genre_ids ?? []).map(id => GENRES[id]).filter(Boolean)),
    total: 1, unitMinutes: m.runtime || undefined,
    finished: true, releaseDate: m.release_date || undefined,
    score: m.vote_average || undefined, url: `https://www.themoviedb.org/movie/${m.id}`,
  }
}

type Page = { results: Movie[] }
export const search = async (term: string, signal?: AbortSignal) =>
  (await get<Page>('/search/movie', { query: term, include_adult: 'false' }, signal)).results.map(fromMovie)
export const details = async (id: string) => fromMovie(await get<Movie>(`/movie/${encodeURIComponent(id)}`))

export async function suggest(genres: string[], liked: { sourceId: string; title: string }[]): Promise<Suggestion[]> {
  const ids = genres.flatMap(g => Object.entries(GENRES).filter(([, n]) => n === g).map(([id]) => id)).slice(0, 3)
  const [top, ...rest] = await Promise.all([
    get<Page>('/discover/movie', {
      sort_by: 'vote_average.desc', 'vote_count.gte': '2000', include_adult: 'false',
      ...(ids.length && { with_genres: ids.join('|') }),
    }),
    ...liked.map(l => get<Page>(`/movie/${l.sourceId}/recommendations`)),
  ])
  return [
    ...rest.flatMap((p, i) => p.results.slice(0, 10).map(m => ({ meta: fromMovie(m), because: liked[i].title }))),
    ...top.results.map(m => ({ meta: fromMovie(m) })),
  ]
}
