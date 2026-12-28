import { dayKey } from '../../src/lib/labels'
import type { Item, Release } from '../../src/lib/types'

export interface Reminder { id: string; at: number; title: string; body: string; itemId?: string }

/** iPhones keep at most 64 waiting notifications per app. */
const MOST = 50
/** When only the day is known, say so in the morning. */
const MORNING = 9

/** What to be told about, and when: the next episode of what you're in the middle of, and movies waiting on your list. */
export function plan(items: Item[], releases: Release[], now: number): Reminder[] {
  const byId = new Map(items.map(i => [i.id, i])), out = new Map<string, { at: number; list: { item: Item; label: string }[] }>()
  for (const r of releases) {
    const item = byId.get(r.itemId)
    if (!item || item.deleted) continue
    if (!(item.status === 'active' || item.status === 'again' || (item.status === 'want' && item.mediaType === 'movie'))) continue
    const at = r.timed ? r.at : new Date(r.at).setHours(MORNING, 0, 0, 0)
    if (at <= now) continue
    // Several things at once make one notification.
    const key = r.timed ? String(at) : `${dayKey(at)} day`, group = out.get(key) ?? { at, list: [] }
    if (!group.list.some(x => x.item.id === item.id)) group.list.push({ item, label: r.label })
    out.set(key, group)
  }
  return [...out].sort((a, b) => a[1].at - b[1].at).slice(0, MOST).map(([key, { at, list }]) => {
    const [{ item, label }] = list
    if (list.length > 1) return { id: `release ${key}`, at, title: `${list.length} new releases`, body: `${list.slice(0, 3).map(x => x.item.title).join(', ')}${list.length > 3 ? ` and ${list.length - 3} more` : ''}` }
    return { id: `release ${key}`, at, title: item.title, body: item.mediaType === 'movie' ? 'Out today' : `${label} is out`, itemId: item.id }
  })
}
