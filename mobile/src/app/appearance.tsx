import { useEffect, useState, type ReactNode } from 'react'
import { Platform, View } from 'react-native'
import { FONTS, LOOKS, PALETTES, PLAIN } from '@lib/looks'
import { saveSettings, useSettings, type Theme } from '@lib/settings'
import { faceOf, loadFont, loadFonts } from '@/fonts'
import { dress } from '@/look'
import { makeColors, oklch, useColors, useDark, useSkin } from '@/theme'
import { Chips, IconBtn, Page, T, useParts } from '@/ui/base'
import { toast } from '@/ui/host'
import { Check, RotateCcw } from '@/ui/icons'
import { Rise, Tap } from '@/ui/motion'

export const ThemeChips = ({ pad = 20 }: { pad?: number }) => <Chips pad={pad} label="Theme" value={useSettings().theme} onChange={v => saveSettings({ theme: v as Theme })} options={[{ value: 'system', label: 'Match phone' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />

const HUES = Array.from({ length: 24 }, (_, i) => i * 15)

/** One choice: a picture of it, and its name. */
function Tile({ label, on, n, onPress, children }: { label: string; on: boolean; n: number; onPress: () => void; children: ReactNode }) {
  const c = useColors(), skin = useSkin()
  return <Rise n={n} style={{ width: '47.8%' }}><Tap accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={label} onPress={onPress} style={{ gap: 10 }}>
    <View style={{ height: 124, borderRadius: skin.r(22), padding: 3, borderWidth: 2.5, borderColor: on ? c.accent : 'transparent' }}><View style={{ flex: 1, borderRadius: skin.r(17), overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>{children}</View></View>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>{on && <Check size={15} strokeWidth={3} color={c.accent} />}<T as="label" weight={on ? 700 : 500} numberOfLines={1}>{label}</T></View></Tap></Rise>
}

/** A small page drawn in a style, whatever the app itself is wearing. */
function Sample({ look }: { look: string }) {
  const s = useSettings(), dark = useDark(), { c, skin } = dress(look, makeColors(s.palette, s.hue, dark), dark), line = (width: `${number}%`, color: string) => <View style={{ height: 6, width, borderRadius: 3 * skin.round, backgroundColor: color }} />
  return <View style={{ alignSelf: 'stretch', flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg, backgroundImage: skin.page }}>
    <View style={[{ width: '68%', gap: 8, padding: 13, borderRadius: 14 * skin.round, backgroundColor: c.surface }, skin.card]}>{line('70%', c.ink)}{line('90%', c.track)}
      <View style={[{ width: 48, height: 20, marginTop: 3, borderRadius: Math.min(10, skin.pill), backgroundColor: c.accent }, skin.main]} /></View></View>
}

export default function Appearance() {
  const s = useSettings(), c = useColors(), skin = useSkin(), dark = useDark(), now = { look: s.look, palette: s.palette, hue: s.hue, font: s.font }, [ready, setReady] = useState(false), { at, bar, part } = useParts('Appearance', ['Style', 'Colours', 'Font'])
  useEffect(() => { void loadFonts().catch(() => {}).finally(() => setReady(true)) }, [])
  const plain = s.look === PLAIN.look && s.palette === PLAIN.palette && s.font === PLAIN.font
  const grid = (children: ReactNode, label: string) => <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 20 }}>{children}</View>
  return (
    <Page title="Appearance" gap={20} actions={!plain && <IconBtn icon={RotateCcw} label="Back to the original look" onPress={() => { saveSettings(PLAIN); toast('Back to the original look', () => saveSettings(now)) }} />}>
      <ThemeChips />{bar}
      {part(<>
        {at === 0 && grid(LOOKS.map(([id, label], n) => <Tile key={id} n={n} label={label} on={s.look === id} onPress={() => saveSettings({ look: id })}><Sample look={id} /></Tile>), 'Style')}
        {at === 1 && <>{s.palette === 'own' && <View accessibilityRole="radiogroup" accessibilityLabel="Your colour" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>{HUES.map(h => { const on = Math.abs(s.hue - h) < 8
          return <Tap key={h} give={.85} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`Hue ${h}`} hitSlop={5} onPress={() => saveSettings({ hue: h })} style={{ width: 36, height: 36, borderRadius: skin.pill(36), backgroundColor: oklch(.58, .15, h), borderWidth: on ? 3 : 0, borderColor: c.ink }} /> })}</View>}
          {grid(PALETTES.map(([id, label], n) => { const p = makeColors(id, s.hue, dark)
            return <Tile key={id} n={n} label={label} on={s.palette === id} onPress={() => saveSettings({ palette: id })}><View style={{ alignSelf: 'stretch', flex: 1 }}><View style={{ flex: 1.7, backgroundColor: p.accent }} /><View style={{ flex: 1, flexDirection: 'row' }}>{[p.bg, p.mark, p.warm].map((x, i) => <View key={i} style={{ flex: 1, backgroundColor: x }} />)}</View></View></Tile> }), 'Colours')}</>}
        {at === 2 && ready && grid(FONTS.map(([id, label], n) => <Tile key={id} n={n} label={label} on={s.font === id} onPress={() => void loadFont(id).then(() => saveSettings({ font: id }))}>
          <View style={{ alignSelf: 'stretch', flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface }}><T as="title" style={[{ fontSize: 40, lineHeight: 52, letterSpacing: 0, fontFamily: Platform.OS === 'ios' ? 'System' : 'sans-serif' }, faceOf(id, 600, true).face]}>Aa</T></View></Tile>), 'Font')}
      </>)}
    </Page>
  )
}
