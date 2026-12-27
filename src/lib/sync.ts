import { db, getMeta, setMeta } from './db'
import { getProfile } from './profile'
import type { Synced } from './types'

export interface CloudRecord {
  kind: 'items' | 'collections' | 'events'
  id: string
  data: Record<string, unknown>
  updated_at: number
  deleted: boolean
}
export interface Cloud {
  userId: string
  /** Records changed after `cursor`, oldest first. */
  pull(cursor: number, limit: number): Promise<(CloudRecord & { seq: number })[]>
  /** Stores each record unless the cloud already has a newer one. */
  push(records: CloudRecord[]): Promise<void>
}

const KINDS = ['items', 'collections', 'events'] as const
const PAGE = 500

export class OtherAccountError extends Error {
  constructor() { super('This device holds a library from another account.') }
}

export const unsyncedCount = async () =>
  (await Promise.all(KINDS.map(k => db.table(k).where('dirty').equals(1).count()))).reduce((a, b) => a + b, (await getProfile()).dirty)

/** Last edit wins, per record. Pulls first so stale local edits lose before they are sent. */
export async function syncOnce(cloud: Cloud) {
  const owner = await getMeta<string>('owner')
  if (owner && owner !== cloud.userId) throw new OtherAccountError()
  if (!owner) await setMeta('owner', cloud.userId)

  let cursor = (await getMeta<number>('cursor')) ?? 0
  for (;;) {
    const rows = await cloud.pull(cursor, PAGE)
    if (!rows.length) break
    await db.transaction('rw', db.items, db.collections, db.events, db.meta, async () => {
      for (const r of rows) {
        const table = db.table(r.kind)
        const local: Synced | undefined = await table.get(r.id)
        if (!local || r.updated_at > local.updatedAt) {
          await table.put({ ...r.data, id: r.id, updatedAt: r.updated_at, deleted: r.deleted, dirty: 0 })
        }
      }
      cursor = rows[rows.length - 1].seq
      await setMeta('cursor', cursor)
    })
    if (rows.length < PAGE) break
  }

  for (const kind of KINDS) {
    const dirty: Synced[] = await db.table(kind).where('dirty').equals(1).toArray()
    for (let i = 0; i < dirty.length; i += PAGE) {
      const batch = dirty.slice(i, i + PAGE)
      await cloud.push(batch.map(({ id, updatedAt, deleted, dirty: _, ...data }) =>
        ({ kind, id, data, updated_at: updatedAt, deleted })))
      await db.transaction('rw', db.table(kind), async () => {
        for (const sent of batch) {
          // Leave it dirty if it was edited again while the request was in flight.
          await db.table(kind).where('id').equals(sent.id)
            .modify((r: Synced) => { if (r.updatedAt === sent.updatedAt) r.dirty = 0 })
        }
      })
    }
  }
}

/** Forgets the library on this device. The cloud copy is untouched. */
export const clearDevice = () =>
  db.transaction('rw', [db.items, db.collections, db.events, db.releases, db.meta], async () => {
    await Promise.all([db.items, db.collections, db.events, db.releases, db.meta].map(t => t.clear()))
  })
