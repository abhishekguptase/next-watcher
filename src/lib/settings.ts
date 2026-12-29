import { useSyncExternalStore } from 'react'
import { knownLooks, PLAIN, type Looks } from './looks'

export type Theme = 'system' | 'light' | 'dark'
interface Settings extends Looks { theme: Theme; tmdbKey: string }

const KEY = 'nexus.settings'
const defaults: Settings = { theme: 'system', tmdbKey: '', ...PLAIN }
function load(): Settings {
  try { const kept = JSON.parse(localStorage.getItem(KEY) ?? '{}'); return { ...defaults, ...kept, ...knownLooks(kept) } } catch { return defaults }
}
let current = load()
const listeners = new Set<() => void>()

export function applyTheme() {
  const dark = current.theme === 'dark' ||
    (current.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
  const root = document.documentElement
  Object.assign(root.dataset, { theme: dark ? 'dark' : 'light', look: current.look, palette: current.palette, font: current.font })
  if (current.palette === 'own') root.style.setProperty('--a', String(current.hue)); else root.style.removeProperty('--a')
  // The browser's own bar takes the menu's colour, which only the stylesheet can work out.
  const probe = document.body.appendChild(document.createElement('i'))
  probe.style.color = 'var(--sunk)'
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', getComputedStyle(probe).color)
  probe.remove()
  listeners.forEach(fn => fn())
}
export function saveSettings(patch: Partial<Settings>) {
  current = { ...current, ...patch }
  localStorage.setItem(KEY, JSON.stringify(current))
  applyTheme()
}
export const followsDevice = () => current.theme === 'system'
const listen = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }
export const useSettings = () => useSyncExternalStore(listen, () => current)
/** What is showing now, whichever way it was decided. */
export const useDark = () => useSyncExternalStore(listen, () => document.documentElement.dataset.theme === 'dark')

export const tmdbKey = () => current.tmdbKey.trim() || import.meta.env.VITE_TMDB_KEY || ''
