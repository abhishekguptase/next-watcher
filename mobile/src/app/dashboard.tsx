import { router, Stack } from 'expo-router'
import { useMemo, useState } from 'react'
import { ScrollView, View } from 'react-native'
import { useEvents, useItems } from '@lib/hooks'
import { duration, statusLabel, TYPE_PLURAL } from '@lib/labels'
import { dashboard, finishedIn, heatmap, streaks, type Range } from '@lib/stats'
import type { Status } from '@lib/types'
import { useColors } from '@/theme'
import { Btn, Empty, Loading, Page, Panel, Select, T, useParts } from '@/ui/base'
import { Columns, Heatmap, hours, Rows, Timeline } from '@/ui/charts'
import { Goal } from '@/ui/personal'
import { openTitle, TitleRow } from '@/ui/titles'

const SHORT: Partial<Record<Status, string>> = { want: 'On the list', again: 'Second time' }

export default function Dashboard() {
  const items = useItems(), events = useEvents(), c = useColors(), thisYear = new Date().getFullYear(), [range, setRange] = useState<Range>(`${thisYear}`), { at, bar } = useParts('Charts', ['Time', 'Goal', 'Past year', 'Taste', 'Library'])
  const s = useMemo(() => items && events && dashboard(items, events, range, Date.now()), [items, events, range]), weeks = useMemo(() => events && heatmap(events, Date.now()), [events])
  if (!items || !events || !s || !weeks) return <Loading />
  if (!items.length) return <Page><Empty title="Nothing to count yet" about="Add a few titles, and your hours, streaks and favourites will build up here."><Btn primary label="Find a title" onPress={() => router.push('/find')} /></Empty></Page>
  const run = streaks(events, Date.now()), years = [...new Set([thisYear, ...events.map(e => new Date(e.at).getFullYear())])].sort((a, b) => b - a)
  const versus = range === '7' ? 'the week before' : range === '30' ? 'the 30 days before' : Number(range) === thisYear ? 'this time last year' : `${Number(range) - 1}`
  const compare = (now: number, was: number | undefined, say: (n: number) => string) => !was ? undefined : now === was ? `Same as ${versus}` : `${say(Math.abs(now - was))} ${now > was ? 'more' : 'less'} than ${versus}`
  const b = s.before, spent = s.totals.watch + s.totals.read, share = (n: number) => (spent ? `${Math.round(n / spent * 100)}% of your time` : ''), busiest = s.weekdays.reduce((a, d) => (d.value > a.value ? d : a)), days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`
  const span = { '7': 'the last 7 days', '30': 'the last 30 days', all: 'all time' }[range as string] ?? range
  const facts: [string, string, string][] = [
    ['Time watching', duration(s.totals.watch), compare(s.totals.watch, b?.watch, duration) ?? share(s.totals.watch)], ['Time reading', duration(s.totals.read), compare(s.totals.read, b?.read, duration) ?? share(s.totals.read)],
    ['Finished', String(s.totals.finished), compare(s.totals.finished, b?.finished, String) ?? `${items.length} in your library`], ['Active days', String(s.totals.days), compare(s.totals.days, b?.days, String) ?? (busiest.value > 0 ? `Busiest day: ${busiest.label}` : '')],
    ['Current streak', days(run.current), `Longest: ${days(run.best)}`]]
  return (
    <Page>
      <Stack.Screen options={{ headerRight: () => <Select compact label="Period" value={range} onChange={v => setRange(v as Range)} options={[{ value: '7', label: 'Last 7 days' }, { value: '30', label: 'Last 30 days' }, ...years.map(y => ({ value: String(y), label: y === thisYear ? 'This year' : String(y) })), { value: 'all', label: 'All time' }]} /> }} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 10 }}>{facts.map(([label, n, more], i) => <View key={label} accessible style={{ width: 148, minHeight: 112, borderRadius: 18, padding: 14, gap: 2, backgroundColor: i === 0 ? c.mark : i === 1 ? c.memory : c.surface }}>
        <T as="small" tone={i === 0 ? 'onMark' : 'muted'}>{label}</T><T as="big" numberOfLines={1} adjustsFontSizeToFit tone={i === 0 ? 'onMark' : 'ink'}>{n}</T><T as="tiny" weight={400} tone={i === 0 ? 'onMark' : 'muted'}>{more}</T></View>)}</ScrollView>
      {bar}
      {at === 0 && <><Timeline key={range} title={`Hours in ${span}`} slots={s.slots} /><Columns title="By weekday" unit="Hours" format={hours} bars={s.weekdays} />{range === 'all' && <T as="small" tone="muted">All-time totals include titles you'd finished before adding them. The charts by date only know what was logged here.</T>}</>}
      {at === 1 && <><Panel title={`Goal for ${thisYear}`}><Goal finished={finishedIn(events, thisYear)} year={thisYear} /></Panel><Panel title="Most of your time">{s.top.length ? <View>{s.top.map(t => <TitleRow key={t.item.id} meta={t.item} line={duration(t.minutes)} onPress={() => openTitle(t.item.id)} />)}</View> : <T tone="muted">Nothing logged in this period.</T>}</Panel></>}
      {at === 2 && <Heatmap weeks={weeks} />}
      {at === 3 && <><Columns title="Your ratings" unit="Titles" bars={s.ratings} note={s.average === undefined ? 'Rate a title to start this off' : `Average ${s.average.toFixed(1)}${s.versus !== undefined && Math.abs(s.versus) >= 0.1 ? `, ${Math.abs(s.versus).toFixed(1)} ${s.versus > 0 ? 'kinder' : 'tougher'} than the public score` : ''}`} /><Rows title="By genre" unit="Hours" format={hours} bars={s.genres} /></>}
      {at === 4 && <><Rows title="Your whole library" unit="Titles" note={`${items.length} ${items.length === 1 ? 'title' : 'titles'}`} bars={s.statuses.map(x => ({ label: SHORT[x.status] ?? statusLabel(x.status), value: x.value }))} /><Rows title="By type" unit="Hours" format={hours} bars={s.types.map(t => ({ label: TYPE_PLURAL[t.type], value: t.value }))} />
        <T as="small" tone="muted">Times use each title's runtime. Where that's unknown, a chapter counts as 8 minutes and an episode as 24 (anime) or 45.</T></>}
    </Page>
  )
}
