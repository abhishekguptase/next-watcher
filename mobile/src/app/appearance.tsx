import { Stack } from 'expo-router'
import { Check, RotateCcw } from '@/ui/icons'
import { Pressable, View } from 'react-native'
import { PALETTES, PLAIN } from '@lib/looks'
import { saveSettings, useSettings, type Theme } from '@lib/settings'
import { makeColors, oklch, useColors, useDark } from '@/theme'
import { Chips, IconBtn, Page, Panel, T } from '@/ui/base'
import { toast } from '@/ui/host'

export const ThemeChips = () => <Chips pad={18} label="Theme" value={useSettings().theme} onChange={v => saveSettings({ theme: v as Theme })} options={[{ value: 'system', label: 'Match phone' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />

const HUES = Array.from({ length: 24 }, (_, i) => i * 15)

export default function Appearance() {
  const s = useSettings(), c = useColors(), dark = useDark(), now = { palette: s.palette, hue: s.hue, font: s.font }, font = s.font === 'system' ? 'system' : 'inter'
  return (
    <Page><Stack.Screen options={{ headerRight: () => <IconBtn icon={RotateCcw} label="Back to the original look" disabled={s.palette === PLAIN.palette && s.font === PLAIN.font} onPress={() => { saveSettings(PLAIN); toast('Back to the original look', () => saveSettings(now)) }} /> }} />
      <Panel title="Light or dark"><ThemeChips /></Panel>
      <Panel title="Colours" about="Every palette has a light and a dark version.">
        <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{PALETTES.map(([id, label]) => { const p = makeColors(id, s.hue, dark), on = s.palette === id
          return <Pressable key={id} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={label} onPress={() => saveSettings({ palette: id })} style={{ width: '47%', flexGrow: 1, borderRadius: 16, borderWidth: 2, borderColor: on ? c.accent : c.line, padding: 10, gap: 8 }}>
            <View style={{ flexDirection: 'row', height: 34, borderRadius: 10, overflow: 'hidden' }}>{[p.bg, p.warm, p.mark, p.accent].map((x, i) => <View key={i} style={{ flex: 1, backgroundColor: x }} />)}</View>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}><T as="label" weight={600} style={{ flex: 1 }}>{label}</T>{on && <Check size={16} strokeWidth={3} color={c.accent} />}</View></Pressable> })}</View>
        {s.palette === 'own' && <View accessibilityRole="radiogroup" accessibilityLabel="Your colour" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 9 }}>{HUES.map(h => { const on = Math.abs(s.hue - h) < 8
          return <Pressable key={h} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`Hue ${h}`} hitSlop={4} onPress={() => saveSettings({ hue: h })} style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: oklch(.58, .15, h), borderWidth: on ? 3 : 0, borderColor: c.ink }} /> })}</View>}</Panel>
      <Panel title="Font" about="Used for headings and text."><Chips pad={18} label="Font" value={font} onChange={v => saveSettings({ font: v })} options={[{ value: 'inter', label: 'Inter' }, { value: 'system', label: "Your phone's own" }]} /></Panel>
      <T as="small" tone="muted">These choices are kept on this phone.</T>
    </Page>
  )
}
