import { db } from './db'
import { changeProgress, changeStatus, type Change } from './progress'
import type { Collection, Item, Meta, Status, Synced } from './types'

const listeners = new Set<() => void>()
/** Called after every local change, so sync can schedule a push. */
export const onLocalChange = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }
export const changed = () => listeners.forEach(fn => fn())

/** Stamps a record as edited; always moves forward even if the device clock went back. */
const touch = <T extends Synced>(r: T): T =>
  ({ ...r, updatedAt: Math.max(Date.now(), r.updatedAt + 1), dirty: 1 })

export const itemId = (m: Pick<Meta, 'source' | 'sourceId' | 'mediaType'>) =>
  // AniList numbers anime and manga together, TMDB and TVmaze separately, so source + id is unique.
  `${m.source}:${m.sourceId}`

async function mutate(id: string, fn: (item: Item, history: Awaited<ReturnType<typeof historyOf>>) => Change) {
  await db.transaction('rw', db.items, db.events, async () => {
    const item = await db.items.get(id)
    if (!item || item.deleted) return
    const change = fn(item, await historyOf(id))
    if (change.item === item) return
    await db.items.put(touch(change.item))
    await db.events.bulkPut(change.events.map(touch))
  })
  changed()
}
const historyOf = (id: string) => db.events.where('itemId').equals(id).toArray()

export const setProgress = (id: string, to: number) =>
  mutate(id, (i, h) => changeProgress(i, h, to, Date.now()))
export const setStatus = (id: string, status: Status) =>
  mutate(id, (i, h) => changeStatus(i, h, status, Date.now()))
export const updateItem = (id: string, patch: Partial<Item>) =>
  mutate(id, i => ({ item: { ...i, ...patch }, events: [] }))

export async function addItem(meta: Meta, status: Status): Promise<string> {
  const id = itemId(meta)
  await db.transaction('rw', db.items, async () => {
    const existing = await db.items.get(id)
    if (existing && !existing.deleted) return
    const now = Date.now()
    const seen = status === 'completed' || status === 'again'
    // Titles finished before they were added carry no history: we don't know when it happened.
    await db.items.put(touch({
      ...meta, id, status,
      progress: status === 'completed' ? meta.total ?? 0 : 0,
      timesCompleted: seen ? 1 : 0,
      review: '', notes: '', favourite: false, addedAt: now,
      updatedAt: existing?.updatedAt ?? 0, deleted: false, dirty: 1,
    }))
  })
  changed()
  return id
}

export async function removeItem(id: string) {
  await db.transaction('rw', db.items, db.events, db.collections, db.releases, async () => {
    const item = await db.items.get(id)
    if (item) await db.items.put(touch({ ...item, deleted: true }))
    await db.events.bulkPut((await historyOf(id)).filter(e => !e.deleted).map(e => touch({ ...e, deleted: true })))
    const lists = await db.collections.filter(c => c.itemIds.includes(id)).toArray()
    await db.collections.bulkPut(lists.map(c => touch({ ...c, itemIds: c.itemIds.filter(x => x !== id) })))
    await db.releases.where('itemId').equals(id).delete()
  })
  changed()
}

export async function setEventDeleted(id: string, deleted: boolean) {
  const e = await db.events.get(id)
  if (e) await db.events.put(touch({ ...e, deleted }))
  changed()
}

export async function createCollection(name: string, itemIds: string[] = []) {
  const now = Date.now()
  const c: Collection = {
    id: crypto.randomUUID(), name, itemIds, createdAt: now, updatedAt: now, deleted: false, dirty: 1,
  }
  await db.collections.add(c)
  changed()
  return c.id
}

export async function updateCollection(id: string, fn: (c: Collection) => Partial<Collection>) {
  await db.transaction('rw', db.collections, async () => {
    const c = await db.collections.get(id)
    if (c) await db.collections.put(touch({ ...c, ...fn(c) }))
  })
  changed()
}
export const toggleInCollection = (id: string, item: string) =>
  updateCollection(id, c => ({
    itemIds: c.itemIds.includes(item) ? c.itemIds.filter(x => x !== item) : [...c.itemIds, item],
  }))

// ---- Backup ----

const SYNCED = ['items', 'collections', 'events'] as const

export async function exportBackup() {
  const [items, collections, events] = await Promise.all(SYNCED.map(t => db.table(t).filter(r => !r.deleted).toArray()))
  const profile = (await db.meta.get('profile'))?.value
  return JSON.stringify({ app: 'next-watcher' /* the earlier name, which every copy of the app can read */, version: 1, profile, items, collections, events }, null, 1)
}

/** Merges a backup in; whichever copy of a record is newer wins. Returns records written. Backups from when the app was called Nexus count too. */
export async function importBackup(text: string) {
  let data: Record<string, unknown>
  try { data = JSON.parse(text) } catch { throw new Error('That file is not an Entertainex backup.') }
  if (!['next-watcher', 'nexus'].includes(data?.app as string) || !SYNCED.every(t => Array.isArray(data[t]))) {
    throw new Error('That file is not an Entertainex backup.')
  }
  let written = 0
  await db.transaction('rw', db.items, db.collections, db.events, db.meta, async () => {
    // The username stays with the account, so it is never restored from a file.
    const { username: _u, since: _s, ...profile } = (data.profile ?? {}) as Record<string, unknown>
    const mine = (await db.meta.get('profile'))?.value as Record<string, unknown> | undefined
    if (typeof profile.updatedAt === 'number' && profile.updatedAt > Number(mine?.updatedAt ?? 0)) {
      await db.meta.put({ key: 'profile', value: { ...profile, username: mine?.username, since: mine?.since, dirty: 1 } })
    }
    for (const t of SYNCED) {
      for (const r of data[t] as Synced[]) {
        if (typeof r?.id !== 'string' || typeof r.updatedAt !== 'number') continue
        const local = await db.table(t).get(r.id)
        if (local && !local.deleted && local.updatedAt >= r.updatedAt) continue
        // Restoring something deleted since needs a fresh stamp, or the deletion would win on sync.
        await db.table(t).put(local?.deleted ? touch({ ...r, updatedAt: local.updatedAt }) : { ...r, dirty: 1 })
        written++
      }
    }
  })
  changed()
  return written
}
