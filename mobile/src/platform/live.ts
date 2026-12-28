import { useEffect, useState } from 'react'
import { store } from './db'

const same = (a: unknown, b: unknown) => Object.is(a, b) ||
  (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => Object.is(x, b[i])))

/** Stands in for dexie-react-hooks: runs a query again after every change, and re-renders only when its answer differs. */
export function useLiveQuery<T>(query: () => Promise<T> | T, deps: unknown[] = []): T | undefined {
  const [value, setValue] = useState<T>()
  useEffect(() => {
    let live = true, turn = 0
    const run = async () => {
      const mine = ++turn, next = await query()
      if (live && mine === turn) setValue(old => (same(old, next) ? old : next))
    }
    void run()
    const stop = store.subscribe(() => void run())
    return () => { live = false; stop() }
  }, deps)
  return value
}
