import type { MediaType, Meta } from '../types'
import { getJson, normaliseGenres, plainText, ProviderError, type Suggestion } from './common'

interface Media {
  id: number
  type: 'ANIME' | 'MANGA'
  countryOfOrigin: string
  title: { english: string | null; romaji: string | null }
  description: string | null
  startDate: { year: number | null; month: number | null; day: number | null }
  genres: string[]
  episodes: number | null
  chapters: number | null
  duration: number | null
  status: string
  averageScore: number | null
  coverImage: { extraLarge: string | null; large: string | null }
  siteUrl: string
}
const FIELDS = `id type countryOfOrigin title{english romaji} description(asHtml:false) startDate{year month day}
 genres episodes chapters duration status averageScore coverImage{extraLarge large} siteUrl`

async function query<T>(q: string, variables: object, signal?: AbortSignal): Promise<T> {
  const r = await getJson<{ data: T; errors?: { message: string }[] }>('AniList', 'https://graphql.anilist.co', {
    method: 'POST', signal,
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ query: q, variables }),
  })
  if (r.errors?.length) throw new ProviderError(`AniList: ${r.errors[0].message}`)
  return r.data
}

export function fromMedia(m: Media): Meta {
  const mediaType: MediaType = m.type === 'ANIME' ? 'anime' : m.countryOfOrigin === 'KR' ? 'manhwa' : 'manga'
  const { year, month, day } = m.startDate
  const title = m.title.english || m.title.romaji || 'Untitled'
  return {
    source: 'anilist', sourceId: String(m.id), mediaType, title,
    altTitle: m.title.romaji && m.title.romaji !== title ? m.title.romaji : undefined,
    poster: m.coverImage.extraLarge ?? m.coverImage.large ?? undefined,
    description: plainText(m.description),
    year: year ?? undefined, genres: normaliseGenres(m.genres),
    total: (m.type === 'ANIME' ? m.episodes : m.chapters) ?? undefined,
    unitMinutes: m.type === 'ANIME' ? m.duration ?? undefined : undefined,
    finished: m.status === 'FINISHED' || m.status === 'CANCELLED',
    releaseDate: year && month && day
      ? `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}` : undefined,
    score: m.averageScore ? m.averageScore / 10 : undefined, url: m.siteUrl,
  }
}

export async function search(term: string, signal?: AbortSignal) {
  const d = await query<Record<'anime' | 'manga', { media: Media[] }>>(`query($s:String){
    anime:Page(perPage:12){media(search:$s,type:ANIME,isAdult:false,format_not:MUSIC){${FIELDS}}}
    manga:Page(perPage:12){media(search:$s,type:MANGA,isAdult:false,format_not:NOVEL){${FIELDS}}}}`, { s: term }, signal)
  return [...d.anime.media, ...d.manga.media].map(fromMedia)
}

export async function details(ids: string[]) {
  const d = await query<{ Page: { media: Media[] } }>(
    `query($ids:[Int]){Page(perPage:50){media(id_in:$ids){${FIELDS}}}}`, { ids: ids.map(Number) })
  return d.Page.media.map(fromMedia)
}

export async function airing(ids: string[]) {
  const out: { sourceId: string; episode: number; at: number }[] = []
  for (let page = 1; page <= 4; page++) {
    const d = await query<{ Page: { pageInfo: { hasNextPage: boolean }; airingSchedules: { episode: number; airingAt: number; mediaId: number }[] } }>(
      `query($ids:[Int],$p:Int){Page(page:$p,perPage:50){pageInfo{hasNextPage}
        airingSchedules(mediaId_in:$ids,notYetAired:true,sort:TIME){episode airingAt mediaId}}}`,
      { ids: ids.map(Number), p: page })
    out.push(...d.Page.airingSchedules.map(a => ({ sourceId: String(a.mediaId), episode: a.episode, at: a.airingAt * 1000 })))
    if (!d.Page.pageInfo.hasNextPage) break
  }
  return out
}

const KNOWN = new Set(['Action', 'Adventure', 'Comedy', 'Drama', 'Fantasy', 'Horror', 'Mahou Shoujo', 'Mecha', 'Music',
  'Mystery', 'Psychological', 'Romance', 'Sci-Fi', 'Slice of Life', 'Sports', 'Supernatural', 'Thriller'])

export async function suggest(kind: 'ANIME' | 'MANGA', genres: string[], likedIds: string[]): Promise<Suggestion[]> {
  const g = genres.filter(x => KNOWN.has(x)).slice(0, 2)
  const d = await query<{
    top: { media: Media[] }
    liked?: { media: { title: Media['title']; recommendations: { nodes: { mediaRecommendation: (Media & { isAdult: boolean; format: string }) | null }[] } }[] }
  }>(`query($t:MediaType${g.length ? ',$g:[String]' : ''}${likedIds.length ? ',$ids:[Int]' : ''}){
    top:Page(perPage:20){media(type:$t,isAdult:false,format_not:NOVEL,sort:SCORE_DESC,popularity_greater:20000${g.length ? ',genre_in:$g' : ''}){${FIELDS}}}
    ${likedIds.length ? `liked:Page(perPage:4){media(id_in:$ids){title{english romaji}
      recommendations(perPage:10,sort:RATING_DESC){nodes{mediaRecommendation{${FIELDS} isAdult format}}}}}` : ''}}`,
    { t: kind, ...(g.length && { g }), ...(likedIds.length && { ids: likedIds.map(Number) }) })
  return [
    ...(d.liked?.media ?? []).flatMap(m => m.recommendations.nodes
      .map(n => n.mediaRecommendation)
      .filter(r => r != null && !r.isAdult && r.format !== 'NOVEL')
      .map(r => ({ meta: fromMedia(r!), because: m.title.english ?? m.title.romaji ?? undefined }))),
    ...d.top.media.map(m => ({ meta: fromMedia(m) })),
  ]
}
