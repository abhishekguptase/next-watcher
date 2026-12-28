import { router } from 'expo-router'
import { Check, Search, Shuffle } from '@/ui/icons'
import { useRef, useState } from 'react'
import { Pressable, RefreshControl, ScrollView, useWindowDimensions, View } from 'react-native'
import { syncNow, useCloud } from '@lib/cloud'
import { useEvents, useItems, useReleases } from '@lib/hooks'
import { dayKey, duration, shortDay, soonLabel, TYPE_PLURAL } from '@lib/labels'
import { saveProfile, useProfile } from '@lib/profile'
import { canAdvance } from '@lib/progress'
import { useRecommendations } from '@lib/recommend'
import { refreshReleases } from '@lib/releases'
import { dashboard, finishedIn, memory, streaks } from '@lib/stats'
import { itemId } from '@lib/store'
import { MEDIA_TYPES, type HistoryEvent, type Item, type Release } from '@lib/types'
import { openLibrary } from '@/browse'
import { useColors } from '@/theme'
import { Btn, Empty, Field, IconBtn, Link, Loading, Meter, Page, Panel, T, useParts } from '@/ui/base'
import { hours } from '@/ui/charts'
import { Goal, openPicker } from '@/ui/personal'
import { Flood, nextUp, openTitle, Poster, Shelf, SuggestionCard, TitleCard, titleActions, TitleRow, useAdder } from '@/ui/titles'

/** What you're in the middle of: swipe between titles, mark the one in front. */
function Stage({ items, soon }: { items: Item[]; soon: (i: Item) => string | undefined }) {
  const c = useColors(), { width } = useWindowDimensions(), [at, setAt] = useState(0), card = width - 40, step = card + 12
  return (
    <View style={{ gap: 10 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={step} decelerationRate="fast" disableIntervalMomentum style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 12 }}
        scrollEventThrottle={32} onScroll={e => setAt(Math.round(e.nativeEvent.contentOffset.x / step))}>
        {items.map(item => {
          const n = nextUp(item)
          return <Flood key={item.id} meta={item} style={{ width: card, flexDirection: 'row', gap: 16, padding: 16 }}>
            <Pressable accessibilityRole="link" accessibilityLabel={`${item.title}, details`} onPress={() => openTitle(item.id)} onLongPress={() => titleActions(item)}><Poster meta={item} width={112} /></Pressable>
            <View style={{ flex: 1, justifyContent: 'space-between' }}>
              <Pressable accessible={false} onPress={() => openTitle(item.id)} style={{ gap: 4 }}>
                <T as="big" numberOfLines={2} style={{ fontSize: 20, lineHeight: 25 }}>{item.title}</T><T weight={500}>{n.more ? n.next : 'Caught up'}</T></Pressable>
              <View style={{ gap: 8 }}>{n.part !== undefined && <Meter part={n.part} on="surface" />}<T as="small" numberOfLines={1}>{(n.more ? n.left : soon(item)) || ' '}</T>
                {n.more ? <Btn small primary icon={Check} label={`Mark ${n.verb}`} hint={n.label} onPress={n.mark} /> : <Btn small label="Details" onPress={() => openTitle(item.id)} />}</View>
            </View></Flood>
        })}
      </ScrollView>
      {items.length > 1 && <View accessible={false} style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }}>
        {items.map((i, n) => <View key={i.id} style={{ width: n === at ? 18 : 6, height: 6, borderRadius: 3, backgroundColor: n === at ? c.accent : c.track }} />)}</View>}
    </View>
  )
}

/** What to say under the greeting: the most useful true thing right now. */
function headline(releases: Release[], byId: Map<string, Item>, streak: number, waiting: number) {
  const due = releases.filter(r => byId.has(r.itemId)), today = due.filter(r => dayKey(r.at) === dayKey(Date.now()))
  if (today.length === 1) return `${byId.get(today[0].itemId)!.title} is out today.`
  if (today.length > 1) return `${byId.get(today[0].itemId)!.title} and ${today.length - 1} more are out today.`
  if (streak >= 3) return `That's ${streak} days in a row. Keep it going.`
  const next = due[0] && byId.get(due[0].itemId)!
  if (next) return `${next.title} ${next.mediaType === 'movie' ? 'comes out' : 'is back'} ${soonLabel(due[0].at)}.`
  return waiting ? `${waiting} ${waiting === 1 ? 'title is' : 'titles are'} waiting where you left ${waiting === 1 ? 'it' : 'them'}.` : 'Nothing on the go. A good night to start something.'
}
const greeting = () => { const h = new Date().getHours(); return h < 5 ? 'Still up' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening' }

function Week({ items, events }: { items: Item[]; events: HistoryEvent[] }) {
  const c = useColors(), s = dashboard(items, events, '7', Date.now()), max = Math.max(...s.slots.map(x => x.watch + x.read)), total = s.totals.watch + s.totals.read, year = new Date().getFullYear()
  return (
    <Panel title="Your week" right={<Link label="Dashboard" onPress={() => router.push('/dashboard')} />}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 18 }}>
        <T as="big" style={{ flex: 1 }}>{total ? duration(total) : 'Quiet so far'}</T>
        <View accessible accessibilityRole="image" accessibilityLabel={s.slots.map(x => `${x.label} ${hours(x.watch + x.read)} hours`).join(', ')} style={{ flexDirection: 'row', gap: 7 }}>
          {s.slots.map(x => <View key={x.full} style={{ alignItems: 'center', gap: 4 }}><View style={{ height: 44, width: 16, borderRadius: 5, backgroundColor: c.raised, justifyContent: 'flex-end', overflow: 'hidden' }}>
            <View style={{ height: max ? `${(x.watch + x.read) / max * 100}%` : 0, backgroundColor: c.watch, borderRadius: 5 }} /></View><T as="tiny" tone="muted">{x.label.slice(0, 1)}</T></View>)}</View>
      </View>
      <Goal finished={finishedIn(events, year)} year={year} />
    </Panel>
  )
}

/** The first visit: a name, then a first title. */
function Welcome({ name }: { name: string }) {
  const [text, setText] = useState('')
  return <Page title={name ? `Welcome, ${name.split(' ')[0]}` : 'Welcome'} about="This place is empty, and it's all yours.">
    {name ? <Panel title="Put something on the shelf" about="Search for something you're watching or reading. The poster, episodes and details fill themselves in."><Btn primary icon={Search} label="Find a title" onPress={() => router.push('/find')} /></Panel>
      : <Panel title="What should this place call you?"><Field label="Your first name" value={text} onChangeText={setText} maxLength={60} autoComplete="given-name" returnKeyType="done" onSubmitEditing={() => { if (text.trim()) void saveProfile({ name: text.trim() }) }} />
        <Btn primary label="Save name" disabled={!text.trim()} onPress={() => void saveProfile({ name: text.trim() })} /></Panel>}
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{MEDIA_TYPES.map(t => <Btn key={t} small label={TYPE_PLURAL[t]} hint={`Find ${TYPE_PLURAL[t]}`} onPress={() => router.push({ pathname: '/find', params: { type: t } })} />)}</View>
  </Page>
}

export default function Home() {
  const items = useItems(), events = useEvents(), me = useProfile(), cloud = useCloud(), order = useRef<string[]>(null), now = Date.now()
  const month = useReleases(dayKey(now), dayKey(now + 30 * 86400_000)), recs = useRecommendations(items, me?.hidden), { added, add } = useAdder(), [pulling, setPulling] = useState(false)
  const byId = new Map((items ?? []).map(i => [i.id, i])), last = new Map<string, number>()
  for (const e of events ?? []) if (!last.has(e.itemId)) last.set(e.itemId, e.at)
  const recency = (i: Item) => last.get(i.id) ?? i.addedAt
  const current = (items ?? []).filter(i => i.status === 'active' || i.status === 'again').sort((a, b) => Number(canAdvance(b)) - Number(canAdvance(a)) || recency(b) - recency(a))
  // Hold the order for this visit, so marking an episode doesn't move the title away from your finger.
  if (events && current.length) order.current ??= current.map(i => i.id)
  const rank = (i: Item) => { const n = order.current?.indexOf(i.id) ?? -1; return n < 0 ? Infinity : n }
  current.sort((a, b) => (rank(a) === rank(b) ? 0 : rank(a) - rank(b)))
  const want = (items ?? []).filter(i => i.status === 'want').sort((a, b) => b.addedAt - a.addedAt).slice(0, 16), rest = current.slice(5)
  const ideas = recs.all.filter(r => (!byId.has(itemId(r.meta)) || added.has(itemId(r.meta))) && !me?.hidden.includes(itemId(r.meta))).slice(0, 14)
  const soon = (month ?? []).filter((r, n, all) => byId.has(r.itemId) && all.findIndex(x => x.itemId === r.itemId) === n).slice(0, 10)
  const { at, bar } = useParts('Shelves', [!!rest.length && 'Keep going', !!want.length && 'Your list', !!soon.length && 'Coming up', !!ideas.length && 'For you'])
  if (!items || !events || !month || !me) return <Loading />
  if (!items.length) return cloud.session && !cloud.lastSync && !cloud.error ? <Page title="Welcome back"><T tone="muted">Fetching your library</T></Page> : <Welcome name={me.name} />
  const week = month.filter(r => dayKey(r.at) < dayKey(now + 7 * 86400_000)), then = memory(items, events, now), W = 112
  const when = (r: Release) => dayKey(r.at) < dayKey(now + 7 * 86400_000) ? soonLabel(r.at) : `on ${shortDay(r.at)}`
  const pull = async () => { setPulling(true); try { await Promise.all([syncNow(), refreshReleases(true)]) } finally { setPulling(false) } }
  return (
    <Page title={`${greeting()}${me.name && `, ${me.name.split(' ')[0]}`}`} about={headline(week, byId, streaks(events, now).current, current.filter(canAdvance).length)} refresh={<RefreshControl refreshing={pulling} onRefresh={pull} />}
      actions={<><IconBtn icon={Shuffle} label="Pick something for me" filled="btn" onPress={() => openPicker(recs.results)} /><IconBtn icon={Search} label="Find or add a title" filled="btn" onPress={() => router.push('/find')} /></>}>
      {current.length ? <Stage items={current.slice(0, 5)} soon={i => { const r = week.find(x => x.itemId === i.id); return r && `Next ${soonLabel(r.at)}` }} />
        : <Panel><Empty title="Nothing on the go" about="Set a title to Watching or Reading and it will wait for you here."><Btn primary label="Choose from your list" onPress={() => openLibrary({ status: 'want' })} /></Empty></Panel>}
      <View style={{ gap: 12 }}>{bar}
        {at === 0 && !!rest.length && <Shelf>{rest.map(i => <TitleCard key={i.id} item={i} width={W} next />)}</Shelf>}
        {at === 1 && !!want.length && <Shelf>{want.map(i => <TitleCard key={i.id} item={i} width={W} />)}</Shelf>}
        {at === 2 && !!soon.length && <Shelf>{soon.map(r => { const i = byId.get(r.itemId)!; return <Pressable key={r.id} accessibilityRole="link" accessibilityLabel={`${i.title}, ${r.label} ${when(r)}`} onPress={() => openTitle(i.id)} style={{ width: W, gap: 2 }}>
          <Poster meta={i} width={W} /><T as="label" weight={600} numberOfLines={1} style={{ marginTop: 6 }}>{i.title}</T><T as="small" tone="muted" numberOfLines={2}>{r.label} {when(r)}</T></Pressable> })}</Shelf>}
        {at === 3 && !!ideas.length && <Shelf>{ideas.map(r => { const id = itemId(r.meta); return <SuggestionCard key={id} meta={r.meta} reason={r.reason} width={W} owned={byId.has(id)} busy={added.has(id) && !byId.has(id)} onAdd={() => void add(r.meta)} /> })}</Shelf>}
      </View>
      <Week items={items} events={events} />
      {then && <Panel tone="memory"><TitleRow meta={then.item} line={then.item.review ? `"${then.item.review}"` : then.item.rating ? `${then.when}, you finished it and gave it ${then.item.rating} out of 10.` : `${then.when}, you finished it. Still thinking about it?`} onPress={() => openTitle(then.item.id)} /></Panel>}
    </Page>
  )
}
