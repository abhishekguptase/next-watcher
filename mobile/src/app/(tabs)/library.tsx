import { router } from 'expo-router'
import { Plus, SlidersHorizontal } from '@/ui/icons'
import { useMemo, useState } from 'react'
import { FlatList, Switch, View } from 'react-native'
import { useItems } from '@lib/hooks'
import { positionLabel, statusLabel, TYPE_PLURAL } from '@lib/labels'
import { saveSettings, useSettings } from '@lib/settings'
import { MEDIA_TYPES, type Item, type MediaType, type Status } from '@lib/types'
import { ALL, setBrowse, useBrowse, type Browse } from '@/browse'
import { useColors } from '@/theme'
import { useGrid } from '@/ui/grid'
import { Btn, Chips, Empty, Backdrop, IconBtn, Loading, Page, SearchBox, Sheet, T, Top, useFoot } from '@/ui/base'
import { inPlay, Mark, metaLine, openTitle, Rating, TitleCard, titleActions, TitleRow } from '@/ui/titles'

const SORTS: Record<string, [string, (a: Item, b: Item) => number]> = {
  updated: ['Recently updated', (a, b) => b.updatedAt - a.updatedAt],
  added: ['Recently added', (a, b) => b.addedAt - a.addedAt],
  title: ['Title', (a, b) => a.title.localeCompare(b.title)],
  rating: ['My rating', (a, b) => (b.rating ?? 0) - (a.rating ?? 0)],
  year: ['Newest release', (a, b) => (b.year ?? 0) - (a.year ?? 0)],
}
const TABS: Status[] = ['active', 'want', 'completed', 'hold', 'dropped', 'again']
const EXTRA = ['type', 'genre', 'year', 'rating'] as const

function Filters({ items, onClose }: { items: Item[]; onClose: () => void }) {
  const b = useBrowse(), genres = [...new Set(items.flatMap(i => i.genres))].sort(), years = [...new Set(items.flatMap(i => i.year ?? []))].sort((x, y) => y - x)
  const { list } = useSettings(), c = useColors()
  const flip = (label: string, on: boolean, set: (v: boolean) => void) => <View style={{ flexDirection: 'row', alignItems: 'center' }}><T weight={600} style={{ flex: 1 }}>{label}</T><Switch accessibilityLabel={label} value={on} onValueChange={set} trackColor={{ true: c.accent, false: c.track }} thumbColor={on ? c.onAccent : '#ffffff'} /></View>
  const row = (k: keyof Browse, label: string, options: [string, string][]) => <View style={{ gap: 8 }}><T weight={600}>{label}</T>
    <Chips pad={24} label={label} value={b[k]} onChange={v => setBrowse({ [k]: v })} options={[...(k === 'sort' ? [] : [{ value: '', label: 'Any' }]), ...options.map(([value, l]) => ({ value, label: l }))]} /></View>
  return <Sheet title="View" onClose={onClose} footer={b.fav || EXTRA.some(k => b[k]) ? <Btn wide label="Clear filters" onPress={() => setBrowse({ type: '', genre: '', year: '', rating: '', fav: '' })} /> : undefined}>
    {flip('Favourites only', !!b.fav, v => setBrowse({ fav: v ? '1' : '' }))}
    {flip('Show as a list', list, v => saveSettings({ list: v }))}
    {row('sort', 'Sort by', Object.entries(SORTS).map(([k, [name]]) => [k, name]))}
    {row('type', 'Type', MEDIA_TYPES.map(t => [t, TYPE_PLURAL[t]]))}
    {!!genres.length && row('genre', 'Genre', genres.map(g => [g, g]))}
    {!!years.length && row('year', 'Year', years.map(y => [String(y), String(y)]))}
    {row('rating', 'My rating', [9, 8, 7, 6, 5].map(n => [String(n), `${n} or more`]))}</Sheet>
}

export default function Library() {
  const items = useItems(), b = useBrowse(), { list } = useSettings(), foot = useFoot(), { columns, W, gap } = useGrid(), [open, setOpen] = useState(false)
  const { matching, shown } = useMemo(() => {
    const q = b.q.toLowerCase().trim()
    // Everything but status, so each status can show how many titles it would list.
    const matching = (items ?? []).filter(i => (!q || i.title.toLowerCase().includes(q) || i.altTitle?.toLowerCase().includes(q)) && (!b.type || i.mediaType === b.type) &&
      (!b.genre || i.genres.includes(b.genre)) && (!b.year || String(i.year) === b.year) && (!b.rating || (i.rating ?? 0) >= Number(b.rating)) && (!b.fav || i.favourite))
    return { matching, shown: matching.filter(i => !b.status || i.status === b.status).sort((SORTS[b.sort] ?? SORTS.updated)[1]) }
  }, [items, b])
  if (!items) return <Loading />
  const add = <IconBtn icon={Plus} label="Add a title" filled="accent" tone="onAccent" onPress={() => router.push('/find')} />
  if (!items.length) return <Page tab title="Library"><Empty title="Nothing here yet"><Btn primary label="Find a title" onPress={() => router.push('/find')} /></Empty></Page>
  const extras = EXTRA.filter(k => b[k]).length + (b.fav ? 1 : 0)
  const clear = () => setBrowse({ ...ALL, sort: b.sort })
  return (
    <View style={{ flex: 1 }}><Backdrop />
      <Top tab title="Library" actions={add} />
      <View style={{ paddingHorizontal: 20, paddingTop: 4, gap: 12 }}>
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}><View style={{ flex: 1 }}><SearchBox value={b.q} onChangeText={q => setBrowse({ q })} placeholder="Search" /></View>
          <IconBtn icon={SlidersHorizontal} size={48} label={extras ? `View, ${extras} filters on` : 'View'} filled={extras ? 'accent' : 'btn'} tone={extras ? 'onAccent' : 'ink'} onPress={() => setOpen(true)} /></View>
        <Chips tabs label="Status" value={b.status} onChange={status => setBrowse({ status })} options={[{ value: '', label: 'All', count: matching.length },
          ...TABS.map(s => ({ value: s, label: statusLabel(s, (b.type || undefined) as MediaType | undefined), count: matching.filter(i => i.status === s).length }))]} />
      </View>
      <FlatList key={`${list ? 'list' : columns} ${b.status}`} showsVerticalScrollIndicator={false} data={shown} keyExtractor={i => i.id} numColumns={list ? 1 : columns} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" initialNumToRender={15}
        columnWrapperStyle={list ? undefined : { gap }} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 20, paddingBottom: foot, gap: list ? 6 : 24 }}
        ListEmptyComponent={<Empty title="No matches"><Btn label="Clear filters" onPress={clear} /></Empty>}
        renderItem={({ item: i, index }) => list ? <TitleRow meta={i} line={i.progress ? positionLabel(i) : metaLine(i)} onPress={() => openTitle(i.id)} onLongPress={() => titleActions(i)} right={<><Rating item={i} /><Mark item={i} size={40} /></>} /> : <TitleCard n={index < 12 ? index : 0} item={i} width={W} next={inPlay(i)} />} />
      {open && <Filters items={items} onClose={() => setOpen(false)} />}
    </View>
  )
}
