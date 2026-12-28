import { createClient } from '@supabase/supabase-js'

/* What the account code needs from the device it runs on. The mobile app swaps this file for its own (mobile/src/platform). */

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

/** Where links in emails lead: always the front page, which is the address Supabase is told to allow. */
export const returnTo = () => `${location.origin}/`

export const isOffline = () => !navigator.onLine

/** Calls back whenever it is worth syncing: back online, back in view, and every two minutes while in view. */
export function onWake(fn: () => void) {
  addEventListener('online', fn)
  document.addEventListener('visibilitychange', fn)
  setInterval(() => { if (!document.hidden) fn() }, 120_000)
}
