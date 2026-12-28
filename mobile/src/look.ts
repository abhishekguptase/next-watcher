import type { ViewStyle } from 'react-native'
import type { Colors } from './colors'

/* The eight styles from the website's Appearance page. Each one says how cards, buttons and fields are made;
   the parts in src/ui ask for these, so no screen needs to know which style is on. */

export interface Skin {
  /** Painted over the page colour. */
  page?: string
  /** Multiplies every corner. */
  round: number
  /** The roundest a pill or a round button may get. */
  pill: number
  card: ViewStyle; flood: ViewStyle; btn: ViewStyle; main: ViewStyle; field: ViewStyle; bar: ViewStyle; sheet: ViewStyle
  /** Around a poster. */
  ring?: ViewStyle
  /** How much of a title's own colour shows, where cards are see-through. */
  tint: number
  heavy?: boolean
}

const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
const two = (n: number) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, '0')
/** `t` of the way from one colour to another. */
export const mix = (a: string, b: string, t: number) => { const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => two(v + (y[i] - v) * t)).join('') }
export const fade = (hex: string, alpha: number) => hex.slice(0, 7) + two(alpha * 255)
const glow = (at: string, color: string, strength: number, size: number) => `radial-gradient(circle ${size}px at ${at}, ${fade(color, strength)} 0%, ${fade(color, 0)} 100%)`

export function dress(look: string, was: Colors, dark: boolean): { c: Colors; skin: Skin } {
  const c = { ...was }, white = '#ffffff', shade = '#17233c'
  const skin: Skin = { round: 1, pill: 999, card: {}, flood: {}, btn: {}, main: {}, field: { borderWidth: 1.5 }, sheet: {}, tint: 1,
    bar: { boxShadow: dark ? '0 10px 28px -6px #000c' : '0 10px 28px -8px #17233c40' } }
  const line = (borderColor: string, borderWidth = 1): ViewStyle => ({ borderWidth, borderColor })
  switch (look) {
    case 'minimal': {
      if (!dark) c.bg = c.surface
      return { c: { ...c, surface: c.bg }, skin: { ...skin, round: .36, pill: 8, card: line(c.line), field: { borderWidth: 1 }, bar: line(c.line), sheet: line(c.line) } }
    }
    case 'neumorphism': {
      const clay = dark ? c.surface : mix(c.raised, c.track, .2), lo = dark ? '#00000099' : mix(c.track, shade, .24), hi = dark ? mix(c.surface, white, .09) : white
      const out = (n: number) => ({ boxShadow: `${n}px ${n}px ${n * 2.4}px -${n / 3}px ${lo}, -${n}px -${n}px ${n * 2.2}px -${n / 4}px ${hi}` }), dent = { boxShadow: `inset 3px 3px 7px -2px ${lo}, inset -3px -3px 7px -2px ${hi}` }
      return { c: { ...c, bg: clay, surface: clay, btn: clay }, skin: { ...skin, round: 1.15, card: out(7), flood: out(6), btn: out(4), main: out(4), field: { borderWidth: 0, ...dent }, bar: out(6) } }
    }
    case 'glass': case 'liquid': {
      const wet = look === 'liquid', k = dark ? .55 : .8
      const page = [glow('8% 2%', dark ? c.h1 : c.movie, dark ? .9 : k, 420), glow('100% 24%', dark ? c.read : c.anime, dark ? .26 : k, 380), glow('40% 104%', dark ? c.h2 : c.manga, dark ? .4 : .6, 460), ...(wet ? [glow('0% 62%', dark ? c.h1 : c.series, dark ? .6 : .9, 300)] : [])].join(', ')
      const shine = dark ? 'inset 0 1px 1px #ffffff59, inset 1px 0 1px #ffffff26, inset 0 -10px 18px -12px #ffffff26' : 'inset 0 1px 1px #ffffff, inset 1px 0 1px #ffffffa6, inset 0 -10px 18px -12px #ffffffd9'
      const under = dark ? '0 12px 28px -14px #000c' : '0 12px 28px -16px #17233c59', edge = dark ? '#ffffff24' : '#ffffffb3', card: ViewStyle = { ...line(edge), backgroundColor: fade(c.surface, wet ? .5 : .62), boxShadow: wet ? `${shine}, ${under}` : under }
      const gloss = dark ? 'linear-gradient(#ffffff2b, #ffffff08 48%, #ffffff00 52%, #ffffff14)' : 'linear-gradient(#ffffff8c, #ffffff14 48%, #ffffff00 52%, #ffffff40)'
      const wetBtn: ViewStyle = { backgroundImage: gloss, boxShadow: dark ? 'inset 0 1px 1px #ffffff4d, 0 4px 12px -6px #000a' : 'inset 0 1px 1px #ffffffe6, 0 4px 12px -6px #17233c59' }
      return { c: { ...c, muted: mix(c.ink, c.bg, .22), btn: mix(c.btn, c.surface, .5) }, skin: { ...skin, page, round: wet ? 1.4 : 1.1, tint: wet ? .5 : .62, card, flood: { ...card, backgroundColor: undefined },
        btn: wet ? wetBtn : line(edge), main: wet ? wetBtn : {}, field: { borderWidth: 1, backgroundColor: fade(c.surface, .7) }, bar: { ...card, backgroundColor: fade(c.surface, .94) }, sheet: line(edge) } }
    }
    case 'brutalism': {
      const hard = (n: number): ViewStyle => ({ ...line(c.ink, 2), boxShadow: `${n}px ${n}px 0 0 ${c.ink}` })
      return { c: { ...c, bg: dark ? c.bg : c.mark, line: c.ink, control: c.ink, track: dark ? c.track : mix(c.bg, c.ink, .18), muted: mix(c.ink, c.bg, .2), mark: dark ? c.mark : c.warm }, skin: { ...skin, round: 0, pill: 0, card: hard(4), flood: hard(4), btn: hard(2), main: hard(2), field: line(c.ink, 2), bar: hard(4), sheet: line(c.ink, 2), ring: line(c.ink, 2), heavy: true } }
    }
    case 'skeuomorphism': {
      const face = dark ? 'linear-gradient(#ffffff2e, #ffffff0d 48%, #00000000 52%, #00000033)' : 'linear-gradient(#ffffffd9, #ffffff40 48%, #17233c0a 52%, #17233c1f)', edge = dark ? '#00000099' : '#17233c47', top = dark ? '#ffffff33' : '#ffffffe6'
      const key: ViewStyle = { ...line(edge), backgroundImage: face, boxShadow: `inset 0 1px 0 ${top}, 0 2px 3px ${dark ? '#000000aa' : '#17233c4d'}` }
      const paper: ViewStyle = { ...line(dark ? '#00000080' : mix(c.track, shade, .14)), backgroundImage: dark ? 'linear-gradient(#ffffff0f, #ffffff00 30%)' : `linear-gradient(#ffffff, ${mix(c.surface, c.bg, .8)})`, boxShadow: `inset 0 1px 0 ${top}, 0 2px 2px ${dark ? '#000000aa' : '#17233c33'}, 0 14px 20px -12px ${dark ? '#000000' : '#17233c73'}` }
      const thread = dark ? '#ffffff08' : '#17233c0a'
      return { c: { ...c, bg: dark ? c.bg : c.raised, muted: mix(c.ink, c.bg, .25) }, skin: { ...skin, page: `linear-gradient(90deg, ${thread}, ${fade(shade, 0)} 6%, ${fade(shade, 0)} 94%, ${thread})`, round: .6, pill: 12, card: paper, flood: { ...paper, backgroundImage: undefined },
        btn: key, main: { ...key, backgroundImage: 'linear-gradient(#ffffff59, #ffffff14 48%, #00000000 52%, #00000033)' }, field: { ...line(edge), boxShadow: `inset 0 2px 5px ${dark ? '#00000088' : '#17233c40'}` }, bar: paper } }
    }
    case 'clay': {
      const puff = dark ? 'inset 0 -8px 14px -6px #00000077, inset 0 5px 9px -2px #ffffff1f' : `inset 0 -8px 14px -6px ${mix(c.mark, c.accent, .3)}, inset 0 6px 10px #ffffff`, under = dark ? '0 14px 24px -14px #000000cc' : `0 14px 24px -14px ${fade(c.accent, .55)}`
      const btn = `${dark ? 'inset 0 -4px 7px -2px #00000066, inset 0 3px 5px #ffffff26' : 'inset 0 -4px 7px -2px #17233c24, inset 0 3px 5px #ffffffd9'}, 0 6px 12px -6px ${dark ? '#000000aa' : fade(c.accent, .5)}`
      return { c: { ...c, bg: dark ? c.bg : c.mark, mark: dark ? c.mark : mix(c.mark, c.accent, .16), muted: mix(c.ink, c.bg, .25) }, skin: { ...skin, round: 1.5, card: { boxShadow: `${puff}, ${under}` }, flood: { boxShadow: `${dark ? puff : 'inset 0 -8px 16px -4px #17233c26, inset 0 6px 12px #ffffffb3'}, ${under}` },
        btn: { boxShadow: btn }, main: { boxShadow: `inset 0 -5px 8px -2px #0000004d, inset 0 4px 6px #ffffff66, 0 8px 14px -6px ${dark ? '#000000aa' : fade(c.accent, .65)}` }, field: { borderWidth: 0, boxShadow: `inset 0 3px 6px ${dark ? '#00000077' : '#17233c26'}` }, bar: { boxShadow: `${puff}, ${under}` } } }
    }
  }
  return { c, skin }
}
