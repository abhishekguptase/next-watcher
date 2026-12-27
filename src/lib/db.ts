import Dexie, { type EntityTable } from 'dexie'
import type { Collection, HistoryEvent, Item, Release } from './types'

// The app's first name. Renaming the database, or any `nexus.` key, would leave existing libraries and settings behind.
export const db = new Dexie('nexus') as Dexie & {
  items: EntityTable<Item, 'id'>
  collections: EntityTable<Collection, 'id'>
  events: EntityTable<HistoryEvent, 'id'>
  releases: EntityTable<Release, 'id'>
  meta: EntityTable<{ key: string; value: unknown }, 'key'>
}
db.version(1).stores({
  items: 'id, dirty',
  collections: 'id, dirty',
  events: 'id, dirty, itemId, at',
  releases: 'id, itemId, at',
  meta: 'key',
})

export const getMeta = async <T>(key: string) => (await db.meta.get(key))?.value as T | undefined
export const setMeta = (key: string, value: unknown) => db.meta.put({ key, value })
