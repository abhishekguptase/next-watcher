import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { db } from './db'
import { dayStart, localReleases } from './releases'
import type { Release } from './types'

/** Where the phone layout in phone.css takes over. */
export const PHONE = '(max-width: 760px)'

export const useItems = () => useLiveQuery(() => db.items.filter(i => !i.deleted).toArray())
export const useItem = (id: string) =>
  useLiveQuery(async () => { const i = await db.items.get(id); return i && !i.deleted ? i : null }, [id])
export const useEvents = () => useLiveQuery(async () =>
  (await db.events.orderBy('at').reverse().toArray()).filter(e => !e.deleted))
export const useCollections = () => useLiveQuery(async () =>
  (await db.collections.toArray()).filter(c => !c.deleted).sort((a, b) => a.name.localeCompare(b.name)))

/** Known releases between two YYYY-MM-DD days (end exclusive), earliest first. */
export function useReleases(from: string, until: string) {
  return useLiveQuery(async () => {
    const [a, b] = [dayStart(from), dayStart(until)]
    const items = await db.items.toArray()
    const live = new Set(items.filter(i => !i.deleted && i.status !== 'dropped').map(i => i.id))
    const fetched: Release[] = await db.releases.where('at').between(a, b).toArray()
    return [...fetched.filter(r => live.has(r.itemId)), ...localReleases(items, a, b)].sort((x, y) => x.at - y.at)
  }, [from, until])
}

export function useDebounced<T>(value: T, ms: number) {
  const [v, set] = useState(value)
  useEffect(() => { const t = setTimeout(() => set(value), ms); return () => clearTimeout(t) }, [value, ms])
  return v
}
