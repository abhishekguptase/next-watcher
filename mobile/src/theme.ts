import { Image } from 'expo-image'
import Storage from 'expo-sqlite/kv-store'
import { useMemo, useSyncExternalStore } from 'react'
import { useColorScheme } from 'react-native'
import { useSettings } from '@lib/settings'
import type { MediaType, Meta } from '@lib/types'

/* The website's colours. "Blue and cream" is written out; the other palettes are worked out from a few numbers,
   by the same formulas as src/looks.css. */

const CREAM = {
  bg: '#faf6ee', surface: '#ffffff', raised: '#f5efe3', track: '#eae1cf', line: '#ebe2d1', btn: '#f0e7d7',
  ink: '#17233c', muted: '#5a6377', control: '#8a8577', accent: '#2457d6', onAccent: '#ffffff', press: '#1b45ad',
  mark: '#e1ebff', onMark: '#173a8f', danger: '#b3261e', memory: '#f3e6cc', watch: '#2f62d9', read: '#b8862f',
  h0: '#eee6d7', h1: '#c5d6fb', h2: '#8fb0f5', h3: '#4f7fe6', h4: '#1d46a8',
  movie: '#bcd0f7', series: '#efe3cb', tv: '#d9e5fb', anime: '#e5d3b3', manga: '#9fbcf0', manhwa: '#f6ebd3', onType: '#17233c',
  warm: '', cool: '',
}
export type Colors = typeof CREAM
const NIGHT: Colors = {
  ...CREAM, bg: '#0f1524', surface: '#182033', raised: '#2a3550', track: '#35415f', line: '#263049', btn: '#202a41',
  ink: '#f3efe6', muted: '#aab3c7', control: '#7482a0', accent: '#8fb2ff', onAccent: '#0f1d3f', press: '#b3cbff',
  mark: '#25365f', onMark: '#d5e2ff', danger: '#ffa196', memory: '#2a3550', watch: '#4f83ee', read: '#b98d45',
  h0: '#2a3550', h1: '#2a437f', h2: '#3f66bd', h3: '#6b94ee', h4: '#b9cfff',
}

export function oklch(l: number, c: number, h: number) {
  const a = c * Math.cos(h * Math.PI / 180), b = c * Math.sin(h * Math.PI / 180)
  const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3, M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3, S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3
  const out = [4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S, -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S, -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S]
  return '#' + out.map(v => {
    const x = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055
    return Math.round(Math.min(1, Math.max(0, x)) * 255).toString(16).padStart(2, '0')
  }).join('')
}

/** a, ac: the accent's hue and strength. n, nc: the greys'. s, sc: the second colour's. */
const NUMBERS: Record<string, [a: number, ac: number, n: number, nc: number, s: number, sc: number]> = {
  sage: [155, .1, 125, 1, 80, 1], rose: [5, .17, 20, .8, 245, .8], lavender: [293, .18, 300, .9, 85, 1],
  terracotta: [40, .13, 70, 1.2, 225, .8], ocean: [215, .1, 215, .9, 45, 1], graphite: [260, .015, 260, .15, 75, .7],
}

export function makeColors(palette: string, own: number, dark: boolean): Colors {
  const numbers = palette === 'own' ? [own, .15, own, .8, (own + 180) % 360, .7] as const : NUMBERS[palette]
  const night = oklch(.29, .0455, 260)
  if (!numbers) return dark ? { ...NIGHT, warm: night, cool: night } : { ...CREAM, warm: oklch(.91, .042, 85), cool: oklch(.91, .0455, 260) }
  const [a, ac, n, nc, s, sc] = numbers, o = oklch
  const type = {
    movie: o(.85, ac * .4, a), series: o(.92, .04 * sc, s), tv: o(.92, ac * .2, a), anime: o(.86, .06 * sc, s),
    manga: o(.78, ac * .55, a), manhwa: o(.95, .03 * sc, s), onType: o(.26, ac * .3, a),
  }
  if (dark) return {
    ...type, danger: NIGHT.danger, warm: o(.29, ac * .35, a), cool: o(.29, ac * .35, a),
    bg: o(.195, ac * .16, a), surface: o(.245, ac * .18, a), raised: o(.33, ac * .22, a), track: o(.38, ac * .25, a), line: o(.315, ac * .2, a), btn: o(.285, ac * .2, a),
    ink: o(.955, .008, s), muted: o(.78, ac * .16, a), control: o(.6, ac * .25, a), accent: o(.79, ac * .75, a), onAccent: o(.22, ac * .4, a), press: o(.87, ac * .45, a),
    mark: o(.37, ac * .5, a), onMark: o(.92, ac * .25, a), memory: o(.33, ac * .22, a), watch: o(.62, ac, a), read: o(.72, .1 * sc, s),
    h0: o(.33, ac * .22, a), h1: o(.42, ac * .6, a), h2: o(.54, ac * .9, a), h3: o(.68, ac, a), h4: o(.85, ac * .5, a),
  }
  return {
    ...type, danger: CREAM.danger, warm: o(.91, .042 * sc, s), cool: o(.91, ac * .35, a),
    bg: o(.972, .011 * nc, n), surface: o(.998, .001, n), raised: o(.948, .015 * nc, n), track: o(.9, .022 * nc, n), line: o(.918, .018 * nc, n), btn: o(.935, .02 * nc, n),
    ink: o(.26, ac * .3, a), muted: o(.47, ac * .18, a), control: o(.6, .02 * nc, n), accent: o(.475, ac, a), onAccent: '#ffffff', press: o(.41, ac * .9, a),
    mark: o(.93, ac * .28, a), onMark: o(.36, ac * .8, a), memory: o(.93, .04 * sc, s), watch: o(.52, ac, a), read: o(.68, .12 * sc, s),
    h0: o(.92, .015 * nc, n), h1: o(.83, ac * .45, a), h2: o(.7, ac * .8, a), h3: o(.56, ac, a), h4: o(.4, ac * .85, a),
  }
}

export function useDark() {
  const { theme } = useSettings(), device = useColorScheme()
  return theme === 'system' ? device === 'dark' : theme === 'dark'
}
let last: { key: string; colors: Colors } | undefined
export function useColors() {
  const { palette, hue } = useSettings(), dark = useDark(), key = `${palette} ${palette === 'own' ? hue : ''} ${dark}`
  // Every piece of text asks for these, so they are only worked out when a choice changes.
  if (last?.key !== key) last = { key, colors: makeColors(palette, hue, dark) }
  return last.colors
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
  return (found ?? (meta ? WARM[meta.mediaType] : true)) ? c.warm : c.cool
}
