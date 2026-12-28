import { createClient, type Session } from '@supabase/supabase-js'
import { useSyncExternalStore } from 'react'
import { noteAccount, syncProfile, type ProfileCloud } from './profile'
import { onLocalChange } from './store'
import { clearDevice, OtherAccountError, syncOnce, type Cloud } from './sync'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_KEY

/** Set while someone is logged in without "Remember me". The cookie of the same name goes when the browser closes. */
const BRIEF = 'nexus.brief'
if (url && typeof document !== 'undefined' && localStorage.getItem(BRIEF) && !document.cookie.includes(`${BRIEF}=`)) {
  localStorage.removeItem(`sb-${new URL(url).hostname.split('.')[0]}-auth-token`) // the name Supabase keeps a session under
  localStorage.removeItem(BRIEF)
}
/** Whether the next session should outlast this browser session. */
export function remember(yes: boolean) {
  if (yes) localStorage.removeItem(BRIEF); else localStorage.setItem(BRIEF, '1')
  document.cookie = `${BRIEF}=1; path=/; SameSite=Lax${yes ? '; max-age=0' : ''}`
}

export const supabase = url && key ? createClient(url, key, { auth: { flowType: 'pkce' } }) : null

interface CloudState {
  /** False until we know whether someone is signed in. */
  ready: boolean
  session: Session | null
  /** Set after following a password reset link. */
  recovering: boolean
  syncing: boolean
  lastSync?: number
  error?: string
  otherAccount: boolean
  /** The project hasn't run 0002_profiles.sql yet. */
  noProfiles: boolean
}
let state: CloudState = { ready: !supabase, noProfiles: false, session: null, recovering: false, syncing: false, otherAccount: false }
const listeners = new Set<() => void>()
export function setCloud(patch: Partial<CloudState>) {
  state = { ...state, ...patch }
  listeners.forEach(fn => fn())
}
export const useCloud = () => useSyncExternalStore(
  fn => { listeners.add(fn); return () => { listeners.delete(fn) } }, () => state)

function supabaseCloud(userId: string): Cloud {
  return {
    userId,
    async pull(cursor, limit) {
      const { data, error } = await supabase!.from('records')
        .select('kind,id,data,updated_at,deleted,seq').gt('seq', cursor).order('seq').limit(limit)
      if (error) throw new Error(error.message)
      return data as Awaited<ReturnType<Cloud['pull']>>
    },
    async push(records) {
      const { error } = await supabase!.rpc('push_records', { records })
      if (error) throw new Error(error.message)
    },
  }
}

/** The table or function isn't there: PostgREST's codes, then Postgres's own. */
const missing = (e: { code?: string }) => ['PGRST202', 'PGRST205', '42P01', '42883'].includes(e.code ?? '')
const fail = (e: { code?: string; message: string }): never => { throw Object.assign(new Error(e.message), { missing: missing(e) }) }

function profileCloud(userId: string): ProfileCloud {
  const table = () => supabase!.from('profiles')
  return {
    async head() {
      const { data, error } = await table().select('username,created_at,updated_at').eq('user_id', userId).maybeSingle()
      if (error) fail(error)
      return data && { username: data.username, since: Date.parse(data.created_at), updated_at: data.updated_at }
    },
    async load() {
      const { data, error } = await table().select('data').eq('user_id', userId).single()
      if (error) fail(error)
      return data!.data
    },
    async save(data, updated_at) {
      const { error } = await table().update({ data, updated_at }).eq('user_id', userId).lt('updated_at', updated_at)
      if (error) fail(error)
    },
  }
}

let running: Promise<void> | null = null
let again = false
export function syncNow(): Promise<void> {
  if (!state.session) return Promise.resolve()
  if (running) { again = true; return running }
  running = (async () => {
    setCloud({ syncing: true })
    try {
      do {
        again = false
        const { id } = state.session!.user
        await syncOnce(supabaseCloud(id))
        // The library still syncs on a project that has no profiles table yet.
        try { await syncProfile(profileCloud(id)); setCloud({ noProfiles: false }) } catch (e) {
          if (!(e as { missing?: boolean }).missing) throw e
          setCloud({ noProfiles: true })
        }
      } while (again && state.session)
      setCloud({ lastSync: Date.now(), error: undefined, otherAccount: false })
    } catch (e) {
      const offline = !navigator.onLine
      setCloud({
        error: offline ? 'You\'re offline. Changes will sync when you reconnect.' : (e as Error).message,
        otherAccount: e instanceof OtherAccountError,
      })
    } finally {
      running = null
      setCloud({ syncing: false })
    }
  })()
  return running
}

export function startCloud() {
  if (!supabase) return
  supabase.auth.onAuthStateChange((event, session) => {
    setCloud({ ready: true, session, ...(event === 'PASSWORD_RECOVERY' && { recovering: true }) })
    // Supabase holds a lock during this callback, so sync has to start after it returns.
    if (session && event !== 'TOKEN_REFRESHED') setTimeout(syncNow, 0)
  })
  let timer: ReturnType<typeof setTimeout>
  onLocalChange(() => { clearTimeout(timer); timer = setTimeout(syncNow, 1500) })
  addEventListener('online', () => void syncNow())
  document.addEventListener('visibilitychange', () => void syncNow())
  setInterval(() => { if (!document.hidden) void syncNow() }, 120_000)
}

// ---- Accounts ----

const NEEDS_SQL = "Usernames aren't set up on this Supabase project yet. Run 0002_profiles.sql there, or use your email for now."

/** Sign-in problems in words that say what to do next. */
export function explain(message: string) {
  if (/invalid login/i.test(message)) return "Those details don't match an account. Check them, or create an account."
  if (/too many attempts/i.test(message)) return 'Too many tries with that username. Wait 15 minutes, or sign in with your email.'
  if (/not confirmed/i.test(message)) return 'Open the link in your confirmation email first, then log in.'
  if (/already registered/i.test(message)) return 'That email already has an account. Log in instead.'
  if (/fetch|network/i.test(message)) return "Couldn't reach the server. Check your connection and try again."
  if (/rate limit|security purposes/i.test(message)) return 'Too many attempts. Wait a minute, then try again.'
  return message
}

export const cleanUsername = (s: string) => s.trim().toLowerCase().replace(/^@/, '')
/** What is wrong with a username, or undefined if it can be used. */
export const usernameProblem = (s: string) => s.length < 3 || s.length > 20 ? 'Use 3 to 20 characters.'
  : /^[a-z0-9_.]+$/.test(s) ? undefined : 'Use only letters, numbers, dots and underscores.'

/** `who` is a username or an email. */
export async function logIn(who: string, password: string) {
  let email = who.trim()
  if (!email.slice(1).includes('@')) {
    const { data, error } = await supabase!.rpc('email_for_sign_in', { name: cleanUsername(email), password })
    if (error) throw new Error(missing(error) ? NEEDS_SQL : explain(error.message))
    if (!data) throw new Error(explain('invalid login'))
    email = data as string
  }
  const { error } = await supabase!.auth.signInWithPassword({ email, password })
  if (error) throw new Error(explain(error.message))
}

/** Undefined when the project can't say, so the caller can carry on. */
export async function usernameFree(name: string): Promise<boolean | undefined> {
  const { data, error } = await supabase!.rpc('username_available', { name })
  return error ? undefined : data as boolean
}

/** Where links in emails lead: always the front page, which is the address Supabase is told to allow. */
export const returnTo = () => `${location.origin}/`
/** True when the person still has to confirm their email. */
export async function signUp(p: { email: string; password: string; username: string; name: string }) {
  const { data, error } = await supabase!.auth.signUp({ email: p.email, password: p.password,
    options: { emailRedirectTo: returnTo(), data: { username: p.username, name: p.name } } })
  if (error) throw new Error(explain(error.message))
  // Supabase hides that an address is taken by returning a user with no identities.
  if (data.user && !data.user.identities?.length) throw new Error(explain('already registered'))
  return !data.session
}

export async function changeUsername(name: string) {
  const user = state.session?.user
  if (!user) throw new Error('Log in to change your username.')
  const { data, error } = await supabase!.from('profiles').update({ username: name }).eq('user_id', user.id).select('username,created_at')
  if (error?.code === '23505') throw new Error('That username is taken. Try another.')
  if (error) throw new Error(missing(error) ? NEEDS_SQL : explain(error.message))
  if (!data?.length) throw new Error("Couldn't find your profile. Log out, log in again, then retry.")
  await noteAccount({ username: name, since: Date.parse(data[0].created_at) })
}

/** Leaves the account and takes the library off this device. The cloud copy is untouched. */
export async function logOut() {
  await supabase?.auth.signOut({ scope: 'local' })
  await running
  await clearDevice()
  setCloud({ lastSync: undefined, error: undefined, otherAccount: false, noProfiles: false })
}
