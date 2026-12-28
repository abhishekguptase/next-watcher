import Storage from 'expo-sqlite/kv-store'
import { useSyncExternalStore } from 'react'
import { Appearance } from 'react-native'
import { knownLooks, PLAIN, type Looks } from '../../../src/lib/looks'
import { env } from './env'

export type Theme = 'system' | 'light' | 'dark'
interface Settings extends Looks { theme: Theme; tmdbKey: string; reminders: boolean; guest: boolean; list: boolean }

const KEY = 'settings'
const defaults: Settings = { theme: 'system', tmdbKey: '', reminders: false, guest: false, list: false, ...PLAIN }
function load(): Settings {
  try { const kept = JSON.parse(Storage.getItemSync(KEY) ?? '{}'); return { ...defaults, ...kept, ...knownLooks(kept) } } catch { return defaults }
}
let current = load()
const listeners = new Set<() => void>()

/** Also recolours what the system draws: the keyboard, menus and date pickers. */
export const applyTheme = () => Appearance.setColorScheme(current.theme === 'system' ? 'unspecified' : current.theme)

export function saveSettings(patch: Partial<Settings>) {
  current = { ...current, ...patch }
  Storage.setItemSync(KEY, JSON.stringify(current))
  if (patch.theme) applyTheme()
  listeners.forEach(fn => fn())
}
export const settings = () => current
export const useSettings = () => useSyncExternalStore(fn => { listeners.add(fn); return () => { listeners.delete(fn) } }, () => current)
export const tmdbKey = () => current.tmdbKey.trim() || env.tmdbKey || ''
