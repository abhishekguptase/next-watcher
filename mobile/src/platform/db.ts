import * as SQLite from 'expo-sqlite'
import type { db as WebDb } from '../../../src/lib/db'
import { Store, type Driver } from './tables'

let open: Promise<SQLite.SQLiteDatabase> | undefined
const file = () => open ??= (async () => {
  const d = await SQLite.openDatabaseAsync('library.db')
  await d.execAsync('PRAGMA journal_mode = WAL; CREATE TABLE IF NOT EXISTS records (tbl TEXT NOT NULL, id TEXT NOT NULL, json TEXT NOT NULL, PRIMARY KEY (tbl, id)) WITHOUT ROWID;')
  return d
})()

const sqlite: Driver = {
  load: async () => (await file()).getAllAsync('SELECT tbl AS "table", id, json FROM records'),
  // The store hands over one batch at a time, so nothing else can slip into this transaction.
  save: async writes => {
    const d = await file()
    await d.withTransactionAsync(async () => {
      const put = await d.prepareAsync('INSERT OR REPLACE INTO records (tbl, id, json) VALUES (?, ?, ?)')
      const drop = await d.prepareAsync('DELETE FROM records WHERE tbl = ? AND id = ?')
      try {
        for (const w of writes) await (w.json === null ? drop.executeAsync(w.table, w.id) : put.executeAsync(w.table, w.id, w.json))
      } finally { await put.finalizeAsync(); await drop.finalizeAsync() }
    })
  },
}

export const store = new Store({ items: 'id', collections: 'id', events: 'id', releases: 'id', meta: 'key' }, sqlite)
/** Shaped like the website's database, so the shared code can't tell them apart. */
export const db = Object.assign(store, store.tables) as unknown as typeof WebDb

export const getMeta = async <T>(key: string) => (await db.meta.get(key))?.value as T | undefined
export const setMeta = (key: string, value: unknown) => db.meta.put({ key, value })
