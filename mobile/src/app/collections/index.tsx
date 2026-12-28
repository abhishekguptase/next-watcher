import { router, Stack } from 'expo-router'
import { Plus } from '@/ui/icons'
import { Pressable, useWindowDimensions, View } from 'react-native'
import { useCollections, useItems } from '@lib/hooks'
import { kinds } from '@lib/labels'
import { createCollection, updateCollection } from '@lib/store'
import type { Collection, Item } from '@lib/types'
import { useColors } from '@/theme'
import { Btn, Empty, IconBtn, Loading, Meter, Page, Panel, T } from '@/ui/base'
import { toast, toastError } from '@/ui/host'
import { Fan, Flood, Poster } from '@/ui/titles'

export const isDone = (i: Item) => i.timesCompleted > 0

/** Collections your library could already fill. */
function ideas(items: Item[], taken: Collection[]) {
  const names = new Set(taken.map(c => c.name.toLowerCase())), kept = items.filter(i => i.status !== 'dropped'), genres = new Map<string, Item[]>()
  for (const i of kept) for (const g of i.genres) genres.set(g, [...genres.get(g) ?? [], i])
  return [
    { name: 'My best rated', items: kept.filter(i => (i.rating ?? 0) >= 8).sort((a, b) => b.rating! - a.rating!) },
    { name: 'Movie night', items: kept.filter(i => i.mediaType === 'movie' && !isDone(i)) },
    ...[...genres].sort((a, b) => b[1].length - a[1].length).slice(0, 3).map(([name, list]) => ({ name, items: list })),
  ].filter(x => x.items.length >= 3 && !names.has(x.name.toLowerCase())).slice(0, 3)
}

export default function Collections() {
  const lists = useCollections(), items = useItems(), c = useColors(), { width } = useWindowDimensions(), columns = Math.max(2, Math.floor(width / 220)), W = (width - 40 - (columns - 1) * 14) / columns
  if (!lists || !items) return <Loading />
  const byId = new Map(items.map(i => [i.id, i])), could = ideas(items, lists), create = () => router.push('/collections/edit')
  const start = async (name: string, inside: Item[]) => { try { const id = await createCollection(name, inside.map(i => i.id)); toast(`${name} created`, () => void updateCollection(id, () => ({ deleted: true }))) } catch (e) { toastError(e) } }
  return (
    <Page><Stack.Screen options={{ headerRight: () => <IconBtn icon={Plus} label="New collection" onPress={create} /> }} />
      {lists.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>{lists.map(l => { const inside = l.itemIds.flatMap(id => byId.get(id) ?? []), done = inside.filter(isDone).length
        return <Pressable key={l.id} accessibilityRole="link" accessibilityLabel={`${l.name}, ${inside.length ? `${done} of ${inside.length} finished` : 'empty'}`} onPress={() => router.push({ pathname: '/collections/[id]', params: { id: l.id } })}
          style={({ pressed }) => ({ width: W, borderRadius: 20, overflow: 'hidden', backgroundColor: c.surface, opacity: pressed ? 0.8 : 1 })}>
          {inside.length ? <Flood meta={inside[0]} style={{ borderRadius: 0, height: 132, padding: 0, alignItems: 'center', justifyContent: 'center' }}><Fan items={inside} width={64} /></Flood> : <View style={{ height: 132, alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: c.raised }}><Plus size={24} color={c.muted} /><T as="small" tone="muted">Add your first title</T></View>}
          <View style={{ padding: 12, gap: 6 }}><T as="label" weight={600} numberOfLines={1}>{l.name}</T><T as="small" tone="muted" numberOfLines={1}>{kinds(inside) || 'Empty for now'}</T><Meter part={inside.length ? done / inside.length : 0} /><T as="small" tone="muted" numberOfLines={1}>{inside.length ? `${done} of ${inside.length} finished` : 'Nothing to finish yet'}</T></View></Pressable> })}</View>
        : <Empty title="No collections yet" about="Group titles any way you like: a marathon, a mood, a list for a friend."><Btn primary icon={Plus} label="New collection" onPress={create} /></Empty>}
      {!!could.length && <Panel title="Ready to make" about="Groups already sitting in your library.">{could.map(x => <View key={x.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flexDirection: 'row' }}>{x.items.slice(0, 3).map((i, n) => <View key={i.id} style={{ marginLeft: n ? -18 : 0 }}><Poster meta={i} width={32} radius={6} /></View>)}</View>
        <View style={{ flex: 1 }}><T as="label" weight={600} numberOfLines={1}>{x.name}</T><T as="small" tone="muted">{x.items.length} titles</T></View><Btn small label="Create" hint={`Create ${x.name}`} onPress={() => void start(x.name, x.items)} /></View>)}</Panel>}
    </Page>
  )
}
