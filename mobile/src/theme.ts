import { Image } from 'expo-image'
import Storage from 'expo-sqlite/kv-store'
import { useMemo, useSyncExternalStore } from 'react'
import { useColorScheme } from 'react-native'
import { useSettings } from '@lib/settings'
import type { MediaType, Meta } from '@lib/types'
import { makeColors } from './colors'
import { dress, fade } from './look'

export type { Colors } from './colors'
export { makeColors, oklch } from './colors'

export function useDark() {
  const { theme } = useSettings(), device = useColorScheme()
  return theme === 'system' ? device === 'dark' : theme === 'dark'
}
let last: { key: string } & ReturnType<typeof dress> | undefined
function useDress() {
  const { palette, hue, look } = useSettings(), dark = useDark(), key = `${look} ${palette} ${palette === 'own' ? hue : ''} ${dark}`
  // Every piece of text asks for these, so they are only worked out when a choice changes.
  if (last?.key !== key) last = { key, ...dress(look, makeColors(palette, hue, dark), dark) }
  return last
}
export const useColors = () => useDress().c
/** How the chosen style draws things. `r` rounds a corner its way, and `pill` a pill or circle of a given height. */
export function useSkin() {
  const { skin } = useDress()
  return { ...skin, r: (n: number) => Math.round(n * skin.round), pill: (height: number) => Math.min(height / 2, skin.pill) }
}

// ---- The colour a title sits on, warm or cool to go with its poster ----

const KEY = 'tints', known = new Map<string, boolean>((() => { try { return JSON.parse(Storage.getItemSync(KEY) ?? '[]') } catch { return [] } })())
const asked = new Set<string>(), subs = new Set<() => void>()
const WARM: Record<MediaType, boolean> = { movie: true, series: true, tv: false, anime: true, manga: false, manhwa: false }
const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz#$%*+,-.:;=?@[]^_{|}~'

/** Reads the average colour out of a one-part blurhash: its four digits after the first two are plain RGB. */
export function isWarm(hash: string) {
  const n = [...hash.slice(2, 6)].reduce((v, ch) => v * 83 + DIGITS.indexOf(ch), 0)
  return (n >> 16) >= (n & 255)
}
async function learn(url: string) {
  if (known.has(url) || asked.has(url)) return
  asked.add(url)
  const hash = await Image.generateBlurhashAsync(url, [1, 1]).catch(() => null)
  if (!hash) return
  known.set(url, isWarm(hash))
  Storage.setItem(KEY, JSON.stringify([...known].slice(-600))).catch(() => {})
  subs.forEach(f => f())
}
export function useTint(meta?: Pick<Meta, 'poster' | 'mediaType'>) {
  const c = useColors(), url = meta?.poster ?? ''
  const found = useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f) } }, () => known.get(url))
  useMemo(() => { if (url) void learn(url) }, [url])
  const tint = (found ?? (meta ? WARM[meta.mediaType] : true)) ? c.warm : c.cool, { tint: shown } = useSkin()
  return shown < 1 ? fade(tint, shown) : tint
}
