import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import { db } from '../src/lib/db'
import { getProfile, saveProfile, syncProfile, type ProfileCloud } from '../src/lib/profile'
import { addItem, exportBackup, importBackup, removeItem, setProgress, updateItem } from '../src/lib/store'
import { clearDevice, OtherAccountError, syncOnce, unsyncedCount, type Cloud, type CloudRecord } from '../src/lib/sync'
import { meta } from './helpers'

/** Same rules as push_records in the migration. */
function fakeCloud(userId = 'u1') {
  const rows = new Map<string, CloudRecord & { seq: number }>()
  let seq = 0
  const cloud: Cloud & { rows: typeof rows; beforePush?: () => Promise<unknown> } = {
    userId, rows,
    pull: async (c, limit) => [...rows.values()].filter(r => r.seq > c).sort((a, b) => a.seq - b.seq).slice(0, limit),
    push: async records => {
      await cloud.beforePush?.()
      for (const r of records) {
        const old = rows.get(r.kind + r.id)
        if (!old || r.updated_at > old.updated_at) rows.set(r.kind + r.id, structuredClone({ ...r, seq: ++seq }))
      }
    },
  }
  return cloud
}
beforeEach(clearDevice)

it('carries a library to a second device', async () => {
  const cloud = fakeCloud()
  const id = await addItem(meta(), 'want')
  await setProgress(id, 2)
  await syncOnce(cloud)
  expect(await unsyncedCount()).toBe(0)
  await clearDevice()
  await syncOnce(cloud)
  expect(await db.items.get(id)).toMatchObject({ progress: 2, status: 'active', dirty: 0 })
  expect(await db.events.count()).toBe(1)
})

it('keeps the newest edit whichever device syncs last', async () => {
  const cloud = fakeCloud()
  const id = await addItem(meta(), 'want')
  await syncOnce(cloud)
  const row = cloud.rows.get('items' + id)!
  await updateItem(id, { notes: 'stale local' })
  const local = (await db.items.get(id))!
  cloud.rows.set('items' + id, { ...row, data: { ...row.data, notes: 'newer remote' }, updated_at: local.updatedAt + 50, seq: 999 })
  await syncOnce(cloud)
  expect((await db.items.get(id))!.notes).toBe('newer remote')

  await updateItem(id, { notes: 'newest local' })
  await syncOnce(cloud)
  expect(cloud.rows.get('items' + id)!.data.notes).toBe('newest local')
})

it('does not lose an edit made while a push is in flight', async () => {
  const cloud = fakeCloud()
  const id = await addItem(meta(), 'want')
  cloud.beforePush = () => updateItem(id, { notes: 'mid-flight' })
  await syncOnce(cloud)
  cloud.beforePush = undefined
  expect(await unsyncedCount()).toBe(1)
  await syncOnce(cloud)
  expect(cloud.rows.get('items' + id)!.data.notes).toBe('mid-flight')
})

it('syncs deletions, and a title can be added back', async () => {
  const cloud = fakeCloud()
  const id = await addItem(meta(), 'want')
  await syncOnce(cloud)
  await removeItem(id)
  await syncOnce(cloud)
  expect(cloud.rows.get('items' + id)!.deleted).toBe(true)
  await addItem(meta(), 'want')
  await syncOnce(cloud)
  expect(cloud.rows.get('items' + id)!.deleted).toBe(false)
})

it('refuses to mix two accounts', async () => {
  await addItem(meta(), 'want')
  await syncOnce(fakeCloud('u1'))
  await expect(syncOnce(fakeCloud('u2'))).rejects.toThrow(OtherAccountError)
})

it('restores a backup, including titles deleted since', async () => {
  const id = await addItem(meta(), 'want')
  await setProgress(id, 2)
  const backup = await exportBackup()
  await removeItem(id)
  expect(await importBackup(backup)).toBe(2)
  expect(await db.items.get(id)).toMatchObject({ deleted: false, progress: 2, dirty: 1 })
  expect(await importBackup(backup.replace('"next-watcher"', '"nexus"'))).toBe(0) // the app's first name: read, with nothing newer in it
  await expect(importBackup('{"app":"other"}')).rejects.toThrow('not an Entertainex backup')
})

function fakeProfiles(data: object = {}, updated_at = 1) {
  const row = { username: 'reader', since: 5, updated_at, data: data as Record<string, unknown> }
  const cloud: ProfileCloud & { row: typeof row; beforeSave?: () => Promise<unknown> } = {
    row,
    head: async () => ({ username: row.username, since: row.since, updated_at: row.updated_at }),
    load: async () => structuredClone(row.data),
    save: async (d, at) => { await cloud.beforeSave?.(); if (at > row.updated_at) { row.data = structuredClone({ ...d }); row.updated_at = at } },
  }
  return cloud
}
it('brings a profile to a new device, and keeps one made before signing up', async () => {
  await syncProfile(fakeProfiles({ name: 'Sam' }))
  expect(await getProfile()).toMatchObject({ name: 'Sam', username: 'reader', dirty: 0, goal: 0 })
  await clearDevice()
  await saveProfile({ name: 'Robin', goal: 20 })
  expect(await unsyncedCount()).toBe(1)
  const cloud = fakeProfiles({ name: 'Sam' })
  await syncProfile(cloud)
  expect(cloud.row.data).toMatchObject({ name: 'Robin', goal: 20 })
  expect(cloud.row.data).not.toHaveProperty('username')
  expect(await unsyncedCount()).toBe(0)
})
it('keeps the newest profile, and an edit made during a save', async () => {
  await saveProfile({ name: 'old' })
  const cloud = fakeProfiles({ name: 'new' }, Date.now() + 1000)
  await syncProfile(cloud)
  expect((await getProfile()).name).toBe('new')
  await saveProfile({ name: 'newer' })
  cloud.beforeSave = () => saveProfile({ bio: 'mid-flight' })
  await syncProfile(cloud)
  cloud.beforeSave = undefined
  expect((await getProfile()).dirty).toBe(1)
  await syncProfile(cloud)
  expect(cloud.row.data).toMatchObject({ name: 'newer', bio: 'mid-flight' })
})
it('carries the profile in a backup, but not the username', async () => {
  await syncProfile(fakeProfiles())
  await saveProfile({ name: 'Sam', avatar: 'data:image/jpeg;base64,xx' })
  const file = await exportBackup()
  await clearDevice()
  await importBackup(file)
  const p = await getProfile()
  expect(p).toMatchObject({ name: 'Sam', avatar: 'data:image/jpeg;base64,xx', dirty: 1 })
  expect(p.username).toBeUndefined()
})
