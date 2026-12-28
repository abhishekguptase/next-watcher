import { createClient } from '@supabase/supabase-js'
import * as Network from 'expo-network'
import Storage from 'expo-sqlite/kv-store'
import { AppState } from 'react-native'
import { env } from './env'

export const supabase = env.supabaseUrl && env.supabaseKey ? createClient(env.supabaseUrl, env.supabaseKey, {
  auth: { flowType: 'pkce', storage: Storage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
}) : null

/** A phone is one person's, so it always stays logged in. */
export const remember = (_yes: boolean) => {}
/** Links in emails open the app. Supabase has to be told to allow this address. */
export const returnTo = () => 'nextwatcher://login'

let offline = false
export const isOffline = () => offline

export function onWake(fn: () => void) {
  const heard = (s: Network.NetworkState) => { const was = offline; offline = s.isConnected === false; if (was && !offline) fn() }
  Network.getNetworkStateAsync().then(heard, () => {})
  Network.addNetworkStateListener(heard)
  AppState.addEventListener('change', s => {
    // Tokens can't be renewed while the app sleeps.
    if (s === 'active') { void supabase?.auth.startAutoRefresh(); fn() } else void supabase?.auth.stopAutoRefresh()
  })
  setInterval(() => { if (AppState.currentState === 'active') fn() }, 120_000)
}
