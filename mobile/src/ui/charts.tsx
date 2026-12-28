import { useMemo, useRef, useState, type ComponentRef } from 'react'
import { PanResponder, Pressable, ScrollView, View } from 'react-native'
import Svg, { Rect, Text as SvgText } from 'react-native-svg'
import type { Bar, Slot } from '@lib/stats'
import { useColors } from '@/theme'
import { Panel, T } from './base'

/** Hours for people: "0.4", "7.5", "42". */
export const hours = (n: number) => (n > 0 && n < 10 ? n.toFixed(1).replace(/\.0$/, '') : String(Math.round(n)))

/** A round number at or above the tallest column, so the axis labels are easy to read. */
function niceTop(max: number) {
  const step = 10 ** Math.floor(Math.log10(max))
  return [1, 2, 4, 6, 8, 10].map(n => n * step).find(n => n >= max)!
}

/** Watching and reading hours over time, stacked. The line above reads out the column under your finger. */
export function Timeline({ title, slots }: { title: string; slots: Slot[] }) {
  const c = useColors(), [on, setOn] = useState<number>(), wide = useRef(1), max = Math.max(...slots.map(s => s.watch + s.read)), top = max > 0 ? niceTop(max) : 1, s = on === undefined ? undefined : slots[on]
  const total = (k: 'watch' | 'read') => slots.reduce((a, x) => a + x[k], 0), every = slots.length > 14 ? 5 : 1, count = slots.length, H = 160
  const touch = useMemo(() => {
    const at = (x: number) => setOn(Math.max(0, Math.min(count - 1, Math.floor(x / wide.current * count))))
    // Sideways reads along the chart; up and down still scrolls the page.
    return PanResponder.create({ onStartShouldSetPanResponder: () => true, onPanResponderGrant: e => at(e.nativeEvent.locationX), onPanResponderMove: (e, g) => { if (Math.abs(g.dx) > Math.abs(g.dy)) at(e.nativeEvent.locationX) } })
  }, [count])
  const key = (color: string, label: string, n: number) => <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: color }} /><T as="small">{label} <T as="small" weight={700}>{hours(n)} hr</T></T></View>
  return (
    <Panel title={title}>
      <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 4 }}>{key(c.watch, 'Watching', s ? s.watch : total('watch'))}{key(c.read, 'Reading', s ? s.read : total('read'))}<T as="small" tone="muted">{s ? s.full : 'In total'}</T></View>
      <View accessible accessibilityRole="image" accessibilityLabel={slots.filter(x => x.watch + x.read > 0).map(x => `${x.full}: ${hours(x.watch)} hours watching, ${hours(x.read)} hours reading`).join('. ') || 'Nothing logged in this period'} style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ height: H, justifyContent: 'space-between', alignItems: 'flex-end' }}>{[top, top / 2, 0].map(n => <T key={n} as="tiny" tone="muted">{hours(n)}</T>)}</View>
        <View style={{ flex: 1 }}><View {...touch.panHandlers} onLayout={e => { wide.current = e.nativeEvent.layout.width }} style={{ height: H, borderBottomWidth: 1, borderColor: c.line }}>
          <View pointerEvents="none" style={{ flex: 1, flexDirection: 'row' }}>{slots.map((x, i) => <View key={i} style={{ flex: 1, justifyContent: 'flex-end', alignItems: 'center', gap: 2, borderRadius: 6, backgroundColor: on === i ? c.raised : 'transparent' }}>
            {x.read > 0 && <View style={{ width: '70%', maxWidth: 24, height: x.read / top * H, minHeight: 2, backgroundColor: c.read, borderTopLeftRadius: 4, borderTopRightRadius: 4 }} />}
            {x.watch > 0 && <View style={{ width: '70%', maxWidth: 24, height: Math.max(2, x.watch / top * H - (x.read > 0 ? 2 : 0)), backgroundColor: c.watch, borderTopLeftRadius: x.read ? 0 : 4, borderTopRightRadius: x.read ? 0 : 4 }} />}</View>)}</View></View>
          <View style={{ flexDirection: 'row', marginTop: 5 }}>{slots.map((x, i) => <View key={i} style={{ flex: 1, alignItems: 'center' }}><T as="tiny" tone="muted" numberOfLines={1} style={{ width: i % every ? 0 : 34 }} center>{i % every ? '' : slots.length === 12 ? x.label.slice(0, 1) : x.label}</T></View>)}</View></View>
      </View>
    </Panel>
  )
}

interface Props { title: string; note?: string; bars: Bar[]; format?: (n: number) => string; unit: string }

/** Vertical bars for ordered categories, each with its number. */
export function Columns({ title, note, bars, unit, format = String }: Props) {
  const c = useColors(), max = Math.max(...bars.map(b => b.value)), H = 110
  return <Panel title={title} about={note}><View style={{ flexDirection: 'row', gap: 6 }}>{bars.map(b => <View key={b.label} accessible accessibilityLabel={`${b.label}: ${format(b.value)} ${unit.toLowerCase()}`} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
    <View style={{ height: H + 18, justifyContent: 'flex-end', alignSelf: 'stretch', alignItems: 'center' }}><T as="tiny" tone="muted">{b.value > 0 ? format(b.value) : ''}</T><View style={{ width: '78%', maxWidth: 30, height: max ? b.value / max * H : 0, backgroundColor: c.watch, borderTopLeftRadius: 4, borderTopRightRadius: 4 }} /></View>
    <T as="tiny" tone="muted" numberOfLines={1}>{b.label}</T></View>)}</View></Panel>
}

export function Rows({ title, note, bars, unit, format = String }: Props) {
  const c = useColors(), max = Math.max(1e-6, ...bars.map(b => b.value))
  return <Panel title={title} about={note}>{bars.some(b => b.value > 0) ? <View style={{ gap: 10 }}>{bars.map(b => <View key={b.label} accessible accessibilityLabel={`${b.label}: ${format(b.value)} ${unit.toLowerCase()}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
    <T as="small" numberOfLines={1} style={{ width: 96 }}>{b.label}</T><View style={{ flex: 1, height: 14 }}><View style={{ width: `${b.value / max * 100}%`, height: 14, borderTopRightRadius: 4, borderBottomRightRadius: 4, backgroundColor: c.watch }} /></View><T as="small" weight={600} style={{ minWidth: 28, textAlign: 'right' }}>{format(b.value)}</T></View>)}</View>
    : <T tone="muted">Nothing in this period.</T>}</Panel>
}

const CELL = 13, STEP = 16
/** A square per day for the past year; darker means longer. Tap one to read it. */
export function Heatmap({ weeks }: { weeks: { at: number; minutes: number }[][] }) {
  const c = useColors(), [on, setOn] = useState<{ at: number; minutes: number }>(), row = useRef<ComponentRef<typeof ScrollView>>(null), shades = [c.h0, c.h1, c.h2, c.h3, c.h4]
  const level = (m: number) => (m <= 0 ? 0 : m > 120 ? 4 : m > 60 ? 3 : m > 30 ? 2 : 1), active = weeks.flat().filter(d => d.minutes > 0), total = active.reduce((s, d) => s + d.minutes, 0)
  const best = active.reduce<{ at: number; minutes: number } | undefined>((a, d) => !a || d.minutes > a.minutes ? d : a, undefined)
  const name = (i: number) => { const m = new Date(weeks[i][0].at).getMonth(); return i > 0 && new Date(weeks[i - 1][0].at).getMonth() !== m && i < weeks.length - 1 ? new Date(weeks[i][0].at).toLocaleDateString(undefined, { month: 'short' }) : '' }
  const facts = [[`${hours(total / 60)} hr`, 'In 12 months'], [`${hours(total / 60 / Math.max(1, active.length))} hr`, 'On an active day'], [best ? `${hours(best.minutes / 60)} hr` : 'None yet', best ? `Best, ${new Date(best.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}` : 'Biggest day']]
  return (
    <Panel title="Your past year">
      <ScrollView ref={row} horizontal showsHorizontalScrollIndicator={false} onContentSizeChange={() => row.current?.scrollToEnd({ animated: false })} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20 }}>
        <Pressable accessibilityRole="image" accessibilityLabel={`Activity on ${active.length} days in the past year`} onPress={e => { const w = weeks[Math.floor(e.nativeEvent.locationX / STEP)]; setOn(w?.[Math.floor((e.nativeEvent.locationY - 18) / STEP)]) }}>
          <Svg pointerEvents="none" width={weeks.length * STEP} height={18 + 7 * STEP}>{weeks.map((w, i) => [name(i) ? <SvgText key={`m${i}`} x={i * STEP} y={11} fontSize={11} fill={c.muted}>{name(i)}</SvgText> : null,
            ...w.map((d, n) => <Rect key={d.at} x={i * STEP} y={18 + n * STEP} width={CELL} height={CELL} rx={3.5} fill={shades[level(d.minutes)]} stroke={on?.at === d.at ? c.ink : 'none'} strokeWidth={1.5} />)])}</Svg></Pressable></ScrollView>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}><T as="small" tone="muted" accessibilityLiveRegion="polite" style={{ flex: 1 }}>{on ? `${new Date(on.at).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}: ${on.minutes ? `${hours(on.minutes / 60)} hr` : 'nothing logged'}` : `Active on ${active.length} ${active.length === 1 ? 'day' : 'days'}`}</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}><T as="tiny" tone="muted">Less </T>{shades.map((x, i) => <View key={i} style={{ width: 11, height: 11, borderRadius: 3, backgroundColor: x }} />)}<T as="tiny" tone="muted"> More</T></View></View>
      <View style={{ flexDirection: 'row', gap: 10 }}>{facts.map(([n, l]) => <View key={l} style={{ flex: 1 }}><T as="head">{n}</T><T as="small" tone="muted">{l}</T></View>)}</View>
    </Panel>
  )
}
