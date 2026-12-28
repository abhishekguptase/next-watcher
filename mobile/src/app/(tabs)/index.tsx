import { router } from 'expo-router'
import { useRef, useState } from 'react'
import { RefreshControl, useWindowDimensions, View } from 'react-native'
import Animated, { interpolate, interpolateColor, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated'
import { syncNow, useCloud } from '@lib/cloud'
import { useEvents, useItems, useReleases } from '@lib/hooks'
import { dayKey, duration, shortDay, soonLabel, TYPE_PLURAL } from '@lib/labels'
import { saveProfile, useProfile } from '@lib/profile'
import { canAdvance } from '@lib/progress'
import { useRecommendations } from '@lib/recommend'
import { refreshReleases } from '@lib/releases'
import { dashboard } from '@lib/stats'
import { itemId } from '@lib/store'
import { MEDIA_TYPES, type HistoryEvent, type Item, type Release } from '@lib/types'
import { openLibrary } from '@/browse'
import { useColors, useSkin } from '@/theme'
import { Btn, Empty, Field, IconBtn, Loading, Meter, Page, Panel, T, useParts } from '@/ui/base'
import { hours } from '@/ui/charts'
import { Check, Search } from '@/ui/icons'
import { Change, Rise, Tap } from '@/ui/motion'
import { Flood, nextUp, openTitle, Poster, Shelf, SuggestionCard, TitleCard, titleActions, useAdder } from '@/ui/titles'

const GAP = 14
/** One card of the stage. It settles into full size as it reaches the middle, and its poster drifts a little behind it. */
function Act({ item, n, x, width, soon }: { item: Item; n: number; x: SharedValue<number>; width: number; soon?: string }) {
  const up = nextUp(item), step = width + GAP
  const card = useAnimatedStyle(() => ({ transform: [{ scale: interpolate(Math.abs(x.value / step - n), [0, 1], [1, .93], 'clamp') }] }))
  const poster = useAnimatedStyle(() => ({ transform: [{ translateX: interpolate(x.value / step - n, [-1, 0, 1], [28, 0, -28], 'clamp') }] }))
  return (
    <Animated.View style={[{ width }, card]}><Flood meta={item} style={{ flexDirection: 'row', gap: 20 }}>
      <Animated.View style={poster}><Tap accessibilityRole="link" accessibilityLabel={`${item.title}, details`} onPress={() => openTitle(item.id)} onLongPress={() => titleActions(item)}><Poster meta={item} width={Math.min(136, width * .38)} radius={18} /></Tap></Animated.View>
      <View style={{ flex: 1, justifyContent: 'space-between', gap: 12 }}>
        <View style={{ gap: 6 }}><T as="big" numberOfLines={3}>{item.title}</T><Change id={item.progress}><T weight={500} numberOfLines={2}>{up.more ? up.next : soon ?? 'Caught up'}</T></Change></View>
        <View style={{ gap: 16 }}>{up.part !== undefined && <Meter part={up.part} on="surface" height={6} />}
          {up.more ? <Btn small primary icon={Check} label={up.verb === 'read' ? 'Read' : 'Watched'} hint={up.label} onPress={up.mark} /> : <Btn small label="Open" onPress={() => openTitle(item.id)} />}</View>
      </View></Flood></Animated.View>
  )
}
function Dot({ n, x, step }: { n: number; x: SharedValue<number>; step: number }) {
  const c = useColors(), skin = useSkin(), near = (v: number) => { 'worklet'; return Math.max(0, 1 - Math.abs(v / step - n)) }
  const style = useAnimatedStyle(() => ({ width: 6 + near(x.value) * 16, backgroundColor: interpolateColor(near(x.value), [0, 1], [c.track, c.accent]) }))
  return <Animated.View style={[{ height: 6, borderRadius: skin.r(3) }, style]} />
}
/** What you're in the middle of: swipe between titles, mark the one in front. */
function Stage({ items, soon }: { items: Item[]; soon: (i: Item) => string | undefined }) {
  const { width: screen } = useWindowDimensions(), width = screen - 40, x = useSharedValue(0), onScroll = useAnimatedScrollHandler(e => { x.value = e.contentOffset.x })
  return (
    <View style={{ gap: 14 }}>
      <Animated.ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={width + GAP} decelerationRate="fast" disableIntervalMomentum scrollEventThrottle={16} onScroll={onScroll}
        style={{ marginHorizontal: -20, marginBottom: -24 }} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 6, paddingBottom: 30, gap: GAP }}>
        {items.map((item, n) => <Act key={item.id} item={item} n={n} x={x} width={width} soon={soon(item)} />)}</Animated.ScrollView>
      {items.length > 1 && <View accessible={false} style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }}>{items.map((i, n) => <Dot key={i.id} n={n} x={x} step={width + GAP} />)}</View>}
    </View>
  )
}

const greeting = () => { const h = new Date().getHours(); return h < 5 ? 'Still up' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening' }

/** Seven bars and a total. The rest is a tap away, on the Dashboard. */
function Week({ items, events }: { items: Item[]; events: HistoryEvent[] }) {
  const c = useColors(), skin = useSkin(), s = dashboard(items, events, '7', Date.now()), max = Math.max(...s.slots.map(x => x.watch + x.read)), total = s.totals.watch + s.totals.read
  return (
    <Tap give={.98} accessibilityRole="link" accessibilityLabel={`This week: ${total ? duration(total) : 'nothing yet'}. ${s.slots.map(x => `${x.label} ${hours(x.watch + x.read)} hours`).join(', ')}`} accessibilityHint="Opens the dashboard" onPress={() => router.push('/dashboard')}>
      <Panel style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1, gap: 2 }}><T as="label" tone="muted">This week</T><T as="big">{total ? duration(total) : 'Nothing yet'}</T></View>
        <View style={{ flexDirection: 'row', gap: 6 }}>{s.slots.map(x => <View key={x.full} style={{ height: 48, width: 12, borderRadius: skin.r(6), backgroundColor: c.track, justifyContent: 'flex-end', overflow: 'hidden' }}>
          <View style={{ height: max ? `${(x.watch + x.read) / max * 100}%` : 0, backgroundColor: c.watch, borderRadius: skin.r(6) }} /></View>)}</View>
      </Panel></Tap>
  )
}

/** The first visit: a name, then a first title. */
function Welcome({ name }: { name: string }) {
  const [text, setText] = useState(''), save = () => { if (text.trim()) void saveProfile({ name: text.trim() }) }
  return <Page tab title={name ? `Hello, ${name.split(' ')[0]}` : 'Welcome'}>
    <Rise>{name ? <Panel title="Add your first title"><Btn primary icon={Search} label="Find a title" onPress={() => router.push('/find')} /></Panel>
      : <Panel title="What should we call you?"><Field label="Your first name" value={text} onChangeText={setText} maxLength={60} autoComplete="given-name" returnKeyType="done" onSubmitEditing={save} /><Btn primary label="Save name" disabled={!text.trim()} onPress={save} /></Panel>}</Rise>
    <Rise n={1} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{MEDIA_TYPES.map(t => <Btn key={t} small label={TYPE_PLURAL[t]} hint={`Find ${TYPE_PLURAL[t]}`} onPress={() => router.push({ pathname: '/find', params: { type: t } })} />)}</Rise>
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
  const want = (items ?? []).filter(i => i.status === 'want').sort((a, b) => b.addedAt - a.addedAt).slice(0, 16), front = current.length > 8 ? 5 : 8, rest = current.slice(front)
  const ideas = recs.all.filter(r => (!byId.has(itemId(r.meta)) || added.has(itemId(r.meta))) && !me?.hidden.includes(itemId(r.meta))).slice(0, 14)
  const soon = (month ?? []).filter((r, n, all) => byId.has(r.itemId) && all.findIndex(x => x.itemId === r.itemId) === n).slice(0, 10)
  const { at, bar, part } = useParts('Shelves', [!!rest.length && 'Keep going', !!want.length && 'Up next', !!soon.length && 'Coming up', !!ideas.length && 'For you'])
  if (!items || !events || !month || !me) return <Loading />
  if (!items.length) return cloud.session && !cloud.lastSync && !cloud.error ? <Page tab title="Welcome back"><T tone="muted">Fetching your library</T></Page> : <Welcome name={me.name} />
  const week = month.filter(r => dayKey(r.at) < dayKey(now + 7 * 86400_000)), W = 128, name = me.name.split(' ')[0]
  const when = (r: Release) => { const s = dayKey(r.at) < dayKey(now + 7 * 86400_000) ? soonLabel(r.at) : shortDay(r.at); return s[0].toUpperCase() + s.slice(1) }
  const pull = async () => { setPulling(true); try { await Promise.all([syncNow(), refreshReleases(true)]) } finally { setPulling(false) } }
  return (
    <Page tab title={name || greeting()} about={name ? greeting() : undefined} refresh={<RefreshControl refreshing={pulling} onRefresh={pull} />}
      actions={<IconBtn icon={Search} label="Find or add a title" onPress={() => router.push('/find')} />}>
      <Rise>{current.length ? <Stage items={current.slice(0, front)} soon={i => { const r = week.find(x => x.itemId === i.id); return r && when(r) }} />
        : <Panel><Empty title="Nothing on the go"><Btn primary label="Choose from your list" onPress={() => openLibrary({ status: 'want' })} /></Empty></Panel>}</Rise>
      <Rise n={2} style={{ gap: 18 }}>{bar}{part(<>
        {at === 0 && !!rest.length && <Shelf>{rest.map((i, n) => <TitleCard key={i.id} n={n} item={i} width={W} next />)}</Shelf>}
        {at === 1 && !!want.length && <Shelf>{want.map((i, n) => <TitleCard key={i.id} n={n} item={i} width={W} />)}</Shelf>}
        {at === 2 && !!soon.length && <Shelf>{soon.map((r, n) => { const i = byId.get(r.itemId)!; return <Rise key={r.id} n={n} style={{ width: W }}><Tap accessibilityRole="link" accessibilityLabel={`${i.title}, ${r.label} ${when(r)}`} onPress={() => openTitle(i.id)}>
          <Poster meta={i} width={W} /><T as="label" weight={600} numberOfLines={1} style={{ marginTop: 10 }}>{i.title}</T><T as="small" tone="muted" numberOfLines={1}>{when(r)}</T></Tap></Rise> })}</Shelf>}
        {at === 3 && !!ideas.length && <Shelf>{ideas.map((r, n) => { const id = itemId(r.meta); return <SuggestionCard key={id} n={n} meta={r.meta} reason={r.reason} width={W} owned={byId.has(id)} busy={added.has(id) && !byId.has(id)} onAdd={() => void add(r.meta)} /> })}</Shelf>}</>)}
      </Rise>
      <Rise n={4}><Week items={items} events={events} /></Rise>
    </Page>
  )
}
