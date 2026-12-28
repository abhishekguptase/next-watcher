import { router } from 'expo-router'
import { Trash2 } from '@/ui/icons'
import { useMemo, useState } from 'react'
import { Pressable, SectionList, View } from 'react-native'
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useEvents, useItems } from '@lib/hooks'
import { dayKey, dayLabel, duration, eventLabel } from '@lib/labels'
import { isReading } from '@lib/progress'
import { setEventDeleted } from '@lib/store'
import type { HistoryEvent, Item } from '@lib/types'
import { openLibrary } from '@/browse'
import { useColors } from '@/theme'
import { Btn, Chips, Empty, Loading, Page, T } from '@/ui/base'
import { toast } from '@/ui/host'
import { openTitle, TitleRow } from '@/ui/titles'

const remove = async (e: HistoryEvent) => { await setEventDeleted(e.id, true); toast('Entry deleted', () => void setEventDeleted(e.id, false)) }

/** Swipe left to delete; screen readers get it as an action. */
function Entry({ e, item }: { e: HistoryEvent; item: Item }) {
  const c = useColors(), time = new Date(e.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
  return (
    <ReanimatedSwipeable friction={1.6} rightThreshold={44} overshootRight={false} renderRightActions={() => <Pressable accessibilityRole="button" accessibilityLabel={`Delete entry: ${item.title}, ${eventLabel(e, item)}`} onPress={() => void remove(e)}
      style={{ width: 88, marginLeft: 8, borderRadius: 14, backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center', gap: 2 }}><Trash2 size={19} color={c.danger} /><T as="small" tone="danger">Delete</T></Pressable>}>
      <View style={{ backgroundColor: c.bg }} accessibilityActions={[{ name: 'delete', label: 'Delete entry' }]} onAccessibilityAction={() => void remove(e)}><TitleRow meta={item} line={eventLabel(e, item)} onPress={() => openTitle(item.id)} right={<T as="small" tone="muted">{time}</T>} /></View>
    </ReanimatedSwipeable>
  )
}

export default function History() {
  const events = useEvents(), items = useItems(), c = useColors(), { bottom } = useSafeAreaInsets(), [show, setShow] = useState('')
  const { byId, every, read } = useMemo(() => { const byId = new Map((items ?? []).map(i => [i.id, i])), every = (events ?? []).filter(e => byId.has(e.itemId)); return { byId, every, read: every.filter(e => isReading(byId.get(e.itemId)!.mediaType)) } }, [events, items])
  const sections = useMemo(() => {
    const only = new Set(read), known = !show || !read.length || read.length === every.length ? every : every.filter(e => only.has(e) === (show === 'read')), days = new Map<string, HistoryEvent[]>()
    for (const e of known) { const k = dayKey(e.at), l = days.get(k); if (l) l.push(e); else days.set(k, [e]) }
    return [...days].map(([key, data]) => ({ key, data }))
  }, [every, read, show])
  if (!events || !items) return <Loading />
  if (!every.length) return <Page><Empty title="No activity yet" about="Each episode, chapter and movie you finish is logged here with its date."><Btn primary label="Open library" onPress={() => { router.dismissAll(); openLibrary() }} /></Empty></Page>
  return (
    <SectionList style={{ flex: 1, backgroundColor: c.bg }} sections={sections} keyExtractor={e => e.id} stickySectionHeadersEnabled contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: bottom + 24 }}
      ListHeaderComponent={read.length && read.length < every.length ? <View style={{ paddingVertical: 6 }}><Chips label="Show" value={show} onChange={setShow} options={[{ value: '', label: 'All', count: every.length }, { value: 'watch', label: 'Watched', count: every.length - read.length }, { value: 'read', label: 'Read', count: read.length }]} /></View> : undefined}
      renderSectionHeader={({ section: { data } }) => <View style={{ backgroundColor: c.bg, paddingTop: 14, paddingBottom: 6, flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}><T as="label" weight={700}>{dayLabel(data[0].at)}</T>
        <T as="small" tone="muted">{data.length} {data.length === 1 ? 'entry' : 'entries'}, {duration(data.reduce((s, e) => s + e.minutes, 0))}</T></View>}
      renderItem={({ item: e }) => <Entry e={e} item={byId.get(e.itemId)!} />} />
  )
}
