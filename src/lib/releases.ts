import { db, getMeta, setMeta } from './db'
import * as anilist from './providers/anilist'
import * as tmdb from './providers/tmdb'
import * as tvmaze from './providers/tvmaze'
import { isReading, unitLabel } from './progress'
import { updateItem } from './store'
import type { Item, Meta, Release } from './types'

const HOUR = 3600_000
const tracked = (i: Item) => !i.deleted && i.status !== 'dropped'

/** Local midnight for a YYYY-MM-DD date. */
export const dayStart = (iso: string) => new Date(`${iso}T00:00`).getTime()

/** Releases we can work out without asking anyone: movie dates and weekly days set by hand. */
export function localReleases(items: Item[], from: number, until: number): Release[] {
  const out: Release[] = []
  for (const i of items.filter(tracked)) {
    if (i.mediaType === 'movie' && i.releaseDate) {
      const at = dayStart(i.releaseDate)
      if (at >= from && at < until) out.push({ id: `${i.id}@date`, itemId: i.id, at, timed: false, label: 'Movie release' })
    }
    if (i.releaseDay != null) {
      const d = new Date(from)
      d.setHours(0, 0, 0, 0)
      d.setDate(d.getDate() + ((i.releaseDay - d.getDay() + 7) % 7))
      for (; d.getTime() < until; d.setDate(d.getDate() + 7)) {
        out.push({
          id: `${i.id}@${d.getTime()}`, itemId: i.id, at: d.getTime(), timed: false,
          label: isReading(i.mediaType) ? 'New chapter' : 'New episode',
        })
      }
    }
  }
  return out
}

/** Only writes when something changed, so a refresh doesn't make every title sync again. */
export async function applyMeta(item: Item, meta: Meta) {
  const { mediaType: _, ...fields } = meta
  const patch = Object.fromEntries(Object.entries(fields).filter(([k, v]) =>
    v !== undefined && JSON.stringify(v) !== JSON.stringify(item[k as keyof Item])))
  if (Object.keys(patch).length) await updateItem(item.id, patch)
}

/** Fetches episode schedules, and new seasons or totals along the way. */
export async function refreshReleases(force = false): Promise<string[]> {
  const checked = (await getMeta<number>('releasesAt')) ?? 0
  if (!force && Date.now() - checked < 12 * HOUR) return []
  const items = (await db.items.toArray()).filter(i => tracked(i))
  const errors = new Set<string>()
  const attempt = async (fn: () => Promise<void>) => {
    try { await fn() } catch (e) { errors.add((e as Error).message) }
  }
  const replace = (ids: string[], rows: Release[]) => db.transaction('rw', db.releases, async () => {
    await db.releases.where('itemId').anyOf(ids).delete()
    await db.releases.bulkPut(rows)
  })

  const ongoing = items.filter(i => !i.finished)
  const ani = ongoing.filter(i => i.source === 'anilist')
  const anilistJob = async () => {
    for (let n = 0; n < ani.length; n += 50) {
      const batch = ani.slice(n, n + 50)
      const byId = new Map(batch.map(i => [i.sourceId, i]))
      await attempt(async () => {
        for (const m of await anilist.details([...byId.keys()])) await applyMeta(byId.get(m.sourceId)!, m)
        const anime = batch.filter(i => i.mediaType === 'anime')
        if (!anime.length) return
        const rows = (await anilist.airing(anime.map(i => i.sourceId))).map(a => {
          const item = byId.get(a.sourceId)!
          return { id: `${item.id}#${a.episode}`, itemId: item.id, at: a.at, timed: true, label: unitLabel(item, a.episode) }
        })
        await replace(anime.map(i => i.id), rows)
      })
    }
  }
  const tvJob = async () => {
    const shows = ongoing.filter(i => i.source === 'tvmaze')
    for (const [n, i] of shows.entries()) {
      // TVmaze allows 20 calls every 10 seconds.
      if (n >= 15) await new Promise(r => setTimeout(r, 600))
      await attempt(async () => {
        const { meta, upcoming } = await tvmaze.details(i.sourceId)
        await applyMeta(i, meta)
        await replace([i.id], upcoming.map(u => ({
          id: `${i.id}#${u.season}-${u.episode}`, itemId: i.id, at: u.at, timed: true, label: `S${u.season} E${u.episode}`,
        })))
      })
    }
  }
  const movieJob = async () => {
    if (!tmdb.enabled()) return
    const unreleased = items.filter(i => i.source === 'tmdb' && (!i.releaseDate || dayStart(i.releaseDate) > Date.now()))
    for (const i of unreleased) await attempt(async () => applyMeta(i, await tmdb.details(i.sourceId)))
  }
  await Promise.all([anilistJob(), tvJob(), movieJob()])
  if (!errors.size) await setMeta('releasesAt', Date.now())
  return [...errors]
}
