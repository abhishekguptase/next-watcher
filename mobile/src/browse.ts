import { router } from 'expo-router'
import { useSyncExternalStore } from 'react'

/** What the library is showing. Kept outside the screen, so other screens can open it on something. */
export const ALL = { q: '', status: '', type: '', genre: '', year: '', rating: '', fav: '', sort: 'updated' }
export type Browse = typeof ALL
let now: Browse = ALL
const subs = new Set<() => void>()
export const setBrowse = (patch: Partial<Browse>) => { now = { ...now, ...patch }; subs.forEach(f => f()) }
export const useBrowse = () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f) } }, () => now)
export function openLibrary(patch: Partial<Browse> = {}) { setBrowse({ ...ALL, sort: now.sort, ...patch }); router.navigate('/library') }
