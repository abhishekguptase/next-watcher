import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import { changed } from './store'

/** What makes the app someone's own. Kept on the device first, then synced like the library. */
export interface ProfileData {
  name: string
  bio: string
  location: string
  languages: string[]
  /** Data URLs, already shrunk. The `At` numbers say which part shows when the frame crops them (0-100). */
  avatar?: string
  avatarAt: number
  banner?: string
  bannerAt: number
  /** Titles to finish this year; 0 means no goal. */
  goal: number
  /** Suggestions turned down, by title ID. */
  hidden: string[]
}
export interface Profile extends ProfileData {
  /** Belongs to the account, so it is only known after signing in. */
  username?: string
  /** When the account was created, in ms. */
  since?: number
  updatedAt: number
  dirty: 0 | 1
}
const BLANK: ProfileData = { name: '', bio: '', location: '', languages: [], avatarAt: 50, bannerAt: 50, goal: 0, hidden: [] }
const KEY = 'profile'

export const getProfile = async (): Promise<Profile> =>
  ({ ...BLANK, updatedAt: 0, dirty: 0, ...(await db.meta.get(KEY))?.value as Partial<Profile> | undefined })
export const useProfile = () => useLiveQuery(getProfile)

const write = (fn: (p: Profile) => Profile) => db.transaction('rw', db.meta, async () => {
  await db.meta.put({ key: KEY, value: fn(await getProfile()) })
})
export async function saveProfile(patch: Partial<ProfileData> | ((p: Profile) => Partial<ProfileData>)) {
  await write(p => ({ ...p, ...(typeof patch === 'function' ? patch(p) : patch), updatedAt: Math.max(Date.now(), p.updatedAt + 1), dirty: 1 }))
  changed()
}
/** For facts that come from the account rather than from an edit here. */
export const noteAccount = (facts: Pick<Profile, 'username' | 'since'>) => write(p => ({ ...p, ...facts }))

export const hideSuggestion = (id: string, hide: boolean) =>
  saveProfile(p => ({ hidden: [...p.hidden.filter(x => x !== id), ...(hide ? [id] : [])].slice(-500) }))

// ---- Sync ----

export interface ProfileCloud {
  /** Everything but the pictures, so checking for changes stays small. */
  head(): Promise<{ username: string; since: number; updated_at: number } | null>
  load(): Promise<Partial<ProfileData>>
  /** Stores the profile unless the cloud already has a newer one. */
  save(data: ProfileData, updated_at: number): Promise<void>
}

/** Last edit wins, for the profile as a whole. */
export async function syncProfile(cloud: ProfileCloud) {
  const head = await cloud.head()
  if (!head) return
  const local = await getProfile()
  if (local.username !== head.username || local.since !== head.since) await noteAccount({ username: head.username, since: head.since })
  if (head.updated_at > local.updatedAt) {
    const data = await cloud.load()
    await write(p => p.updatedAt >= head.updated_at ? p
      : { ...BLANK, ...data, username: p.username, since: p.since, updatedAt: head.updated_at, dirty: 0 })
  } else if (local.dirty) {
    const { username: _u, since: _s, updatedAt, dirty: _d, ...data } = local
    await cloud.save(data, updatedAt)
    // Stay dirty if it was edited again while the request was in flight.
    await write(p => (p.updatedAt === updatedAt ? { ...p, dirty: 0 } : p))
  }
}

// ---- Pictures ----

/** Shrinks a chosen picture so it can be stored with the profile. */
export async function readPicture(file: File, longest: number): Promise<string> {
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error("That file isn't a picture this browser can open. Try a JPG or PNG.") })
  const scale = Math.min(1, longest / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff' // JPG has no transparency
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas.toDataURL('image/jpeg', 0.84)
}
