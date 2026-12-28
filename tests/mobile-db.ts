import { Store, type Write } from '../mobile/src/platform/tables'

/** The phone's storage with a plain Map where SQLite would be, so the same tests can run against it. */
export const disk = new Map<string, Write>()
export const db: any = new Store({ items: 'id', collections: 'id', events: 'id', releases: 'id', meta: 'key' }, {
  load: async () => [],
  save: async writes => { for (const w of writes) if (w.json === null) disk.delete(`${w.table} ${w.id}`); else disk.set(`${w.table} ${w.id}`, w) },
})
for (const [name, table] of Object.entries(db.tables)) db[name] = table
export const getMeta = async (key: string) => (await db.meta.get(key))?.value
export const setMeta = (key: string, value: unknown) => db.meta.put({ key, value })
