/** Everything on the Appearance page. The values become data attributes that looks.css answers to. */
export const LOOKS = [
  ['classic', 'Classic', 'Soft cards on a warm page'],
  ['minimal', 'Minimalism', 'Thin lines, no shadows'],
  ['neumorphism', 'Neumorphism', 'Pressed from one soft surface'],
  ['glass', 'Glassmorphism', 'Frosted panes over colour'],
  ['liquid', 'Liquid glass', 'Clear, curved and glossy'],
  ['brutalism', 'Brutalism', 'Hard edges and heavy lines'],
  ['skeuomorphism', 'Skeuomorphism', 'Paper, stitching, real buttons'],
  ['clay', 'Claymorphism', 'Rounded, puffy and playful'],
] as const
export const PALETTES = [['cream', 'Blue and cream'], ['sage', 'Sage'], ['rose', 'Rose'], ['lavender', 'Lavender'], ['terracotta', 'Terracotta'], ['ocean', 'Ocean'], ['graphite', 'Graphite'], ['own', 'Your own']] as const
export const FONTS = [['instrument', 'Instrument', 'Clean and modern'], ['nunito', 'Nunito', 'Rounded and friendly'], ['grotesk', 'Space Grotesk', 'Sharp and technical'],
  ['lora', 'Lora', 'Elegant headings'], ['literata', 'Literata', 'Like a good book'], ['mono', 'JetBrains Mono', 'Typewriter'], ['system', 'System', "Your device's own"]] as const

export interface Looks { look: string; palette: string; hue: number; font: string }
export const PLAIN: Looks = { look: 'classic', palette: 'cream', hue: 330, font: 'instrument' }

/** Whatever was stored, as choices that still exist. */
export function knownLooks(s: Partial<Looks>): Looks {
  const pick = (list: readonly (readonly string[])[], v: string | undefined, or: string) => list.some(([id]) => id === v) ? v! : or
  return { look: pick(LOOKS, s.look, PLAIN.look), palette: pick(PALETTES, s.palette, PLAIN.palette), font: pick(FONTS, s.font, PLAIN.font),
    hue: typeof s.hue === 'number' && s.hue >= 0 && s.hue <= 360 ? s.hue : PLAIN.hue }
}
