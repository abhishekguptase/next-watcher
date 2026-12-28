import { router } from 'expo-router'
import { useMemo, useState } from 'react'
import { ScrollView, View } from 'react-native'
import { useEvents, useItems } from '@lib/hooks'
import { duration, statusLabel, TYPE_PLURAL } from '@lib/labels'
import { dashboard, finishedIn, heatmap, streaks, type Range } from '@lib/stats'
import type { Status } from '@lib/types'
import { useColors, useSkin } from '@/theme'
import { Btn, Empty, Loading, Page, Panel, Select, T, useParts } from '@/ui/base'
import { Columns, Heatmap, hours, Rows, Timeline } from '@/ui/charts'
import { Rise } from '@/ui/motion'
import { Goal } from '@/ui/personal'
import { openTitle, TitleRow } from '@/ui/titles'

const SHORT: Partial<Record<Status, string>> = { want: 'On the list', again: 'Second time' }

export default function Dashboard() {
  const items = useItems(), events = useEvents(), c = useColors(), skin = useSkin(), thisYear = new Date().getFullYear(), [range, setRange] = useState<Range>(`${thisYear}`), { at, bar, part } = useParts('Charts', ['Time', 'Goal', 'Past year', 'Taste', 'Library'])
  const s = useMemo(() => items && events && dashboard(items, events, range, Date.now()), [items, events, range]), weeks = useMemo(() => events && heatmap(events, Date.now()), [events])
  if (!items || !events || !s || !weeks) return <Loading />
  if (!items.length) return <Page title="Dashboard"><Empty title="Nothing to count yet"><Btn primary label="Find a title" onPress={() => router.push('/find')} /></Empty></Page>
  const run = streaks(events, Date.now()), years = [...new Set([thisYear, ...events.map(e => new Date(e.at).getFullYear())])].sort((a, b) => b - a)
  const b = s.before, days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`, versus = range === '7' || range === '30' ? 'before' : Number(range) === thisYear ? 'last year' : `${Number(range) - 1}`
  // Only the difference, and only when there is something to compare with.
  const compare = (now: number, was: number | undefined, say: (n: number) => string) => !was || now === was ? '' : `${now > was ? '+' : '-'}${say(Math.abs(now - was))} on ${versus}`
  const facts: [string, string, string][] = [
    ['Watching', duration(s.totals.watch), compare(s.totals.watch, b?.watch, duration)], ['Reading', duration(s.totals.read), compare(s.totals.read, b?.read, duration)],
    ['Finished', String(s.totals.finished), compare(s.totals.finished, b?.finished, String)], ['Active days', String(s.totals.days), compare(s.totals.days, b?.days, String)], ['Streak', days(run.current), `Best: ${days(run.best)}`]]
  return (
    <Page title="Dashboard" gap={22} actions={<Select compact style={{ marginRight: 12 }} label="Period" value={range} onChange={v => setRange(v as Range)} options={[{ value: '7', label: 'Last 7 days' }, { value: '30', label: 'Last 30 days' }, ...years.map(y => ({ value: String(y), label: y === thisYear ? 'This year' : String(y) })), { value: 'all', label: 'All time' }]} />}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 8, gap: 14 }}>{facts.map(([label, n, more], i) => <Rise key={label} n={i}><View accessible style={[{ width: 156, minHeight: 116, borderRadius: skin.r(22), padding: 18, gap: 4 }, skin.card, { backgroundColor: i === 0 ? c.mark : i === 1 ? c.memory : skin.card.backgroundColor ?? c.surface }]}>
        <T as="small" tone={i === 0 ? 'onMark' : 'muted'}>{label}</T><T as="big" numberOfLines={1} adjustsFontSizeToFit tone={i === 0 ? 'onMark' : 'ink'}>{n}</T><T as="tiny" weight={400} tone={i === 0 ? 'onMark' : 'muted'}>{more}</T></View></Rise>)}</ScrollView>
      <Rise n={2} style={{ gap: 18 }}>{bar}{part(<>
      {at === 0 && <><Timeline key={range} title="Hours" slots={s.slots} /><Columns title="By weekday" unit="Hours" format={hours} bars={s.weekdays} /></>}
      {at === 1 && <><Panel title={`Goal for ${thisYear}`}><Goal finished={finishedIn(events, thisYear)} year={thisYear} /></Panel><Panel title="Most of your time">{s.top.length ? <View>{s.top.map(t => <TitleRow key={t.item.id} meta={t.item} line={duration(t.minutes)} onPress={() => openTitle(t.item.id)} />)}</View> : <T tone="muted">Nothing logged in this period.</T>}</Panel></>}
      {at === 2 && <Heatmap weeks={weeks} />}
      {at === 3 && <><Columns title="Your ratings" unit="Titles" bars={s.ratings} note={s.average === undefined ? 'Rate a title to start this off' : `Average ${s.average.toFixed(1)}${s.versus !== undefined && Math.abs(s.versus) >= 0.1 ? `, ${Math.abs(s.versus).toFixed(1)} ${s.versus > 0 ? 'kinder' : 'tougher'} than the public score` : ''}`} /><Rows title="By genre" unit="Hours" format={hours} bars={s.genres} /></>}
      {at === 4 && <><Rows title="Your library" unit="Titles" bars={s.statuses.map(x => ({ label: SHORT[x.status] ?? statusLabel(x.status), value: x.value }))} /><Rows title="By type" unit="Hours" format={hours} bars={s.types.map(t => ({ label: TYPE_PLURAL[t.type], value: t.value }))} /></>}</>)}</Rise>
    </Page>
  )
}
