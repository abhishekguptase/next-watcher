import { ChevronLeft, ChevronRight, RotateCcw } from '@/ui/icons'
import { useMemo, useState } from 'react'
import { PanResponder, RefreshControl, View } from 'react-native'
import { useItems, useReleases } from '@lib/hooks'
import { dayKey, dayLabel } from '@lib/labels'
import { dayStart, refreshReleases } from '@lib/releases'
import { useColors, useSkin } from '@/theme'
import { IconBtn, Loading, Notice, Page, Panel, T } from '@/ui/base'
import { toast } from '@/ui/host'
import { Rise, Swap, Tap } from '@/ui/motion'
import { openTitle, TitleRow } from '@/ui/titles'

export default function Calendar() {
  const today = new Date(), first = new Date(today.getFullYear(), today.getMonth(), 1), c = useColors(), skin = useSkin()
  const [back, setBack] = useState(false), [month, setMonth] = useState(first), [day, setDay] = useState<string>(), [busy, setBusy] = useState(false), [errors, setErrors] = useState<string[]>([])
  const y = month.getFullYear(), m = month.getMonth(), items = useItems(), releases = useReleases(dayKey(+month), dayKey(+new Date(y, m + 1, 1)))
  const move = (n: number) => { setBack(n < 0); setMonth(old => new Date(old.getFullYear(), old.getMonth() + n, 1)); setDay(undefined) }
  // A sideways swipe turns the page.
  const swipe = useMemo(() => PanResponder.create({ onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 24 && Math.abs(g.dx) > Math.abs(g.dy) * 2, onPanResponderRelease: (_, g) => { if (Math.abs(g.dx) > 50) move(g.dx < 0 ? 1 : -1) } }), [])
  if (!items || !releases) return <Loading />
  const byId = new Map(items.map(i => [i.id, i])), byDay = new Map<string, typeof releases>()
  for (const r of releases) if (byId.has(r.itemId)) byDay.set(dayKey(r.at), [...(byDay.get(dayKey(r.at)) ?? []), r])
  const todayKey = dayKey(+today), past = +month < +first, here = +month === +first
  const cells = [...Array.from({ length: month.getDay() }, () => 0), ...Array.from({ length: new Date(y, m + 1, 0).getDate() }, (_, i) => i + 1)]
  while (cells.length % 7) cells.push(0)
  const listed = [...byDay].filter(([k]) => (day ? k === day : k >= todayKey || past))
  const refresh = async () => { setBusy(true); const failed = await refreshReleases(true); setErrors(failed); setBusy(false); if (!failed.length) toast('Release dates are up to date') }
  return (
    <Page tab title={month.toLocaleDateString(undefined, { month: 'long', ...(y !== today.getFullYear() && { year: 'numeric' }) })} refresh={<RefreshControl refreshing={busy} onRefresh={refresh} />}
      actions={<>{!here && <IconBtn icon={RotateCcw} label="Back to this month" onPress={() => { setMonth(first); setDay(undefined) }} />}<IconBtn icon={ChevronLeft} label="Previous month" onPress={() => move(-1)} /><IconBtn icon={ChevronRight} label="Next month" onPress={() => move(1)} /></>}>
      {!!errors.length && <Notice failed text={errors.join('\n')} />}
      <View {...swipe.panHandlers}><Rise><Swap id={+month} back={back}><Panel style={{ padding: 12, gap: 6 }}>
        <View style={{ flexDirection: 'row' }} accessible={false} importantForAccessibility="no-hide-descendants">{['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <T key={i} as="small" tone="muted" center style={{ flex: 1 }}>{d}</T>)}</View>
        {Array.from({ length: cells.length / 7 }, (_, w) => <View key={w} style={{ flexDirection: 'row' }}>{cells.slice(w * 7, w * 7 + 7).map((n, i) => {
          if (!n) return <View key={i} style={{ flex: 1 }} />
          const k = dayKey(+new Date(y, m, n)), count = byDay.get(k)?.length ?? 0, on = day === k, now = k === todayKey
          return <Tap key={i} give={.88} accessibilityRole="button" disabled={!count} accessibilityState={{ selected: on, disabled: !count }} accessibilityLabel={`${dayLabel(dayStart(k))}, ${count} ${count === 1 ? 'release' : 'releases'}`} onPress={() => setDay(on ? undefined : k)}
            style={{ flex: 1, height: 46, alignItems: 'center', justifyContent: 'center' }}><View style={{ width: 42, height: 42, borderRadius: skin.pill(42), alignItems: 'center', justifyContent: 'center', gap: 3, backgroundColor: on ? c.accent : count ? c.mark : 'transparent', borderWidth: now ? 1.5 : 0, borderColor: c.accent }}>
              <T as="label" weight={count || now ? 700 : 400} tone={on ? 'onAccent' : count ? 'onMark' : 'muted'}>{n}</T>
              {!!count && <View style={{ flexDirection: 'row', gap: 3 }}>{Array.from({ length: Math.min(3, count) }, (_, x) => <View key={x} style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: on ? c.onAccent : c.accent }} />)}</View>}</View></Tap>
        })}</View>)}
      </Panel></Swap></Rise></View>
      {!listed.length && <T tone="muted" center>Nothing scheduled</T>}
      {listed.map(([k, list], n) => <Rise key={k} n={n + 1} style={{ gap: 6 }}><T as="head">{dayLabel(dayStart(k))}</T>{list.map(r => <TitleRow key={r.id} meta={byId.get(r.itemId)!} onPress={() => openTitle(r.itemId)}
        line={`${r.label}${r.timed ? `, ${new Date(r.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}` : ''}`} />)}</Rise>)}
    </Page>
  )
}
