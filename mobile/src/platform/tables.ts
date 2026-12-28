/* The website keeps its library in IndexedDB through Dexie, which React Native doesn't have. This is the small part of
   Dexie the shared code uses, held in memory and written through to the device's own database.
   It knows nothing about SQLite, so the website's tests can run against it too. */

type Row = Record<string, any>
/** `json` is null for a row that was deleted. */
export interface Write { table: string; id: string; json: string | null }
export interface Driver {
  load(): Promise<{ table: string; id: string; json: string }[]>
  /** Stores all of them or none. */
  save(writes: Write[]): Promise<void>
}

export class Table<T extends object = Row> {
  rows = new Map<string, T>()
  constructor(readonly name: string, readonly key: string, private store: Store) {}

  async get(id: string): Promise<T | undefined> { await this.store.ready; return this.rows.get(id) }
  async toArray(): Promise<T[]> { await this.store.ready; return [...this.rows.values()] }
  async count() { await this.store.ready; return this.rows.size }
  put(row: T) { return this.bulkPut([row]) }
  bulkPut(rows: T[]) { return this.store.write(() => rows.forEach(r => this.store.set(this, (r as Row)[this.key], r))) }
  add(row: T) {
    return this.store.write(() => {
      const id = (row as Row)[this.key]
      if (this.rows.has(id)) throw new Error(`${this.name} already holds ${id}`)
      this.store.set(this, id, row)
    })
  }
  clear() { return this.store.write(() => [...this.rows.keys()].forEach(id => this.store.set(this, id, undefined))) }
  filter(test: (row: T) => boolean) { return new Query(this, this.store, test) }
  orderBy(field: string) { return new Query(this, this.store, () => true, field) }
  where(field: string) {
    const by = (test: (v: any) => boolean) => new Query(this, this.store, (r: T) => test((r as Row)[field]))
    return {
      equals: (v: unknown) => by(x => x === v),
      anyOf: (list: unknown[]) => { const all = new Set(list); return by(x => all.has(x)) },
      between: (a: number, b: number) => by(x => x >= a && x < b),
    }
  }
}

class Query<T extends object> {
  private down = false
  constructor(private table: Table<T>, private store: Store, private test: (r: T) => boolean, private order?: string) {}
  reverse() { this.down = !this.down; return this }
  private list() {
    const out = [...this.table.rows.values()].filter(this.test), f = this.order
    if (f) out.sort((a, b) => (a as Row)[f] < (b as Row)[f] ? -1 : (a as Row)[f] > (b as Row)[f] ? 1 : 0)
    return this.down ? out.reverse() : out
  }
  async toArray() { await this.store.ready; return this.list() }
  async count() { await this.store.ready; return this.list().length }
  delete() { return this.store.write(() => this.list().forEach(r => this.store.set(this.table, (r as Row)[this.table.key], undefined))) }
  modify(change: (r: T) => void) {
    return this.store.write(() => this.list().forEach(r => { const copy = { ...r }; change(copy); this.store.set(this.table, (copy as Row)[this.table.key], copy) }))
  }
}

export class Store {
  readonly tables: Record<string, Table<any>> = {}
  readonly ready: Promise<void>
  private listeners = new Set<() => void>()
  /** While a transaction runs: what to store when it ends, and how to take it back. */
  private open?: { writes: Map<string, Write>; undo: (() => void)[] }
  private last: Promise<unknown> = Promise.resolve()

  constructor(schema: Record<string, string>, private driver: Driver) {
    for (const [name, key] of Object.entries(schema)) this.tables[name] = new Table(name, key, this)
    this.ready = driver.load().then(rows => { for (const r of rows) this.tables[r.table]?.rows.set(r.id, JSON.parse(r.json)) })
    this.ready.catch(() => {}) // whoever reads first hears about it
  }
  table(name: string) { return this.tables[name] }
  subscribe(fn: () => void) { this.listeners.add(fn); return () => { this.listeners.delete(fn) } }

  /** Everything `fn` writes is stored together, and nothing else runs in between. Takes Dexie's arguments; the tables don't matter here. */
  transaction<R>(_mode: string, ...rest: unknown[]): Promise<R> {
    const fn = rest[rest.length - 1] as () => Promise<R>
    const run = this.last.then(() => this.ready).then(async () => {
      const mine = this.open = { writes: new Map<string, Write>(), undo: [] as (() => void)[] }
      try {
        const result = await fn()
        this.open = undefined
        if (mine.writes.size) { await this.driver.save([...mine.writes.values()]); this.listeners.forEach(l => l()) }
        return result
      } catch (e) {
        this.open = undefined
        mine.undo.reverse().forEach(u => u())
        throw e
      }
    })
    this.last = run.catch(() => {})
    return run
  }
  /** One write: part of the transaction that is open, or a transaction of its own. */
  async write(fn: () => void) {
    if (this.open) return fn()
    await this.transaction('rw', async () => fn())
  }
  set(table: Table<any>, id: string, row: object | undefined) {
    const was = table.rows.get(id)
    this.open!.undo.push(() => { if (was) table.rows.set(id, was); else table.rows.delete(id) })
    if (row) table.rows.set(id, row); else table.rows.delete(id)
    this.open!.writes.set(`${table.name} ${id}`, { table: table.name, id, json: row ? JSON.stringify(row) : null })
  }
}
