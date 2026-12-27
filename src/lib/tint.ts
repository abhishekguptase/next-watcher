import { useSyncExternalStore, type CSSProperties } from 'react'
import type { MediaType, Meta } from './types'

/** The one flat colour a title is known by, read from its own poster. */
export interface Tint { hue: number; chroma: number }

const FALLBACK: Record<MediaType, number> = { movie: 35, series: 75, tv: 245, anime: 0, manga: 160, manhwa: 300 }
const KEY = 'nexus.tints-3', KEEP = 600

function load() {
  try { return new Map<string, Tint>(JSON.parse(localStorage.getItem(KEY) ?? '[]')) } catch { return new Map<string, Tint>() }
}
try { localStorage.removeItem('nexus.tints-2') } catch { /* the previous palette's cache */ }
const known = load()
const subs = new Set<() => void>()
let saving: ReturnType<typeof setTimeout> | undefined

function toOklch(r: number, g: number, b: number) {
  const lin = (v: number) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  const [R, G, B] = [lin(r), lin(g), lin(b)]
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B)
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B)
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B)
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  return { chroma: Math.hypot(a, bb), hue: (Math.atan2(bb, a) * 180 / Math.PI + 360) % 360 }
}

/** The hue covering the most vivid area. A black-and-white poster has none, and gives undefined. */
export function dominant(rgba: ArrayLike<number>): Tint | undefined {
  const BINS = 24, bins = Array.from({ length: BINS }, () => ({ w: 0, c: 0, x: 0, y: 0 }))
  let total = 0
  for (let i = 0; i < rgba.length; i += 4) {
    const { chroma, hue } = toOklch(rgba[i], rgba[i + 1], rgba[i + 2])
    if (chroma < 0.03) continue
    const bin = bins[Math.floor(hue / 360 * BINS) % BINS], a = hue * Math.PI / 180
    bin.w += chroma; bin.c += chroma * chroma; bin.x += Math.cos(a) * chroma; bin.y += Math.sin(a) * chroma
    total++
  }
  if (total < rgba.length / 4 * 0.04) return undefined
  const best = bins.reduce((a, b) => (b.w > a.w ? b : a))
  return {
    hue: Math.round((Math.atan2(best.y, best.x) * 180 / Math.PI + 360) % 360),
    chroma: Number(Math.min(0.16, Math.max(0.12, best.c / best.w)).toFixed(3)),
  }
}

/** Called by each poster as it loads. */
export function learnTint(url: string, img: HTMLImageElement) {
  if (known.has(url)) return
  try {
    const canvas = document.createElement('canvas')
    canvas.width = 24; canvas.height = 36
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    ctx.drawImage(img, 0, 0, 24, 36)
    known.set(url, dominant(ctx.getImageData(0, 0, 24, 36).data) ?? { hue: 165, chroma: 0.015 })
  } catch { return } // the host doesn't allow reading its images; the fallback colour stays
  subs.forEach(f => f())
  clearTimeout(saving)
  saving = setTimeout(() => {
    try { localStorage.setItem(KEY, JSON.stringify([...known].slice(-KEEP))) } catch { /* only a cache */ }
  }, 500)
}

/** The two grounds a title can sit on, one for warm posters and one for cool ones: beige and pale blue unless another palette is chosen. */
export function palette({ hue }: Pick<Tint, 'hue'>) {
  const g = hue < 115 || hue >= 340 ? 'warm' : 'cool'
  return { '--hue': `var(--${g}-hue)`, '--chroma': `var(--${g}-chroma)` } as CSSProperties
}

export function useTint(meta: Pick<Meta, 'poster' | 'mediaType'>): CSSProperties {
  const found = useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f) } }, () => known.get(meta.poster ?? ''))
    ?? { hue: FALLBACK[meta.mediaType], chroma: 0.12 }
  return palette(found)
}
