import { router } from 'expo-router'
import { Plus, Shuffle, SlidersHorizontal, X } from '@/ui/icons'
import { useState } from 'react'
import { RefreshControl, View } from 'react-native'
import { useItems } from '@lib/hooks'
import { statusLabel, TYPE_PLURAL } from '@lib/labels'
import { useProfile } from '@lib/profile'
import { tasteProfile, useRecommendations, type Recommendation } from '@lib/recommend'
import { tmdbKey } from '@lib/settings'
import { itemId } from '@lib/store'
import { MEDIA_TYPES, type MediaType } from '@lib/types'
import { Btn, Chips, Empty, IconBtn, Loading, Notice, Page, Sheet, T, useParts } from '@/ui/base'
import { useGrid } from '@/ui/grid'
import { Rise, Swap, Tap } from '@/ui/motion'
import { openPicker } from '@/ui/personal'
import { Flood, metaLine, openSuggestion, openTitle, Poster, Score, Shelf, SuggestionCard, turnDown, useAdder } from '@/ui/titles'

/** Splits suggestions into rows that say why they are there: titles you liked first, then by type. */
function rows(list: Recommendation[]) {
  const because = new Map<string, Recommendation[]>()
  for (const r of list) if (r.because) because.set(r.because, [...(because.get(r.because) ?? []), r])
  const liked = [...because].filter(([, l]) => l.length >= 5).slice(0, 4), used = new Set(liked.flatMap(([, l]) => l))
  // Web series and TV shows share a row; few services tell them apart.
  const kinds: [string, MediaType[]][] = [['Movies', ['movie']], ['Shows', ['series', 'tv']], ['Anime', ['anime']], ['Manga', ['manga']], ['Manhwa', ['manhwa']]]
  return [...kinds.map(([name, types]) => [name, list.filter(r => !used.has(r) && types.includes(r.meta.mediaType))] as const).filter(([, l]) => l.length),
    ...liked.map(([t, l]) => [`Because of ${t}`, l] as const)]
}

export default function Discover() {
  const items = useItems(), profile = useProfile(), recs = useRecommendations(items, profile?.hidden), { added, add } = useAdder(), { W, gap } = useGrid(), [open, setOpen] = useState(false)
  const [type, setType] = useState(''), [genre, setGenre] = useState('')
  const owned = new Set((items ?? []).map(i => i.id))
  // Titles added from here stay put, marked as added, rather than shifting the row.
  const picks = recs.all.filter(r => (!owned.has(itemId(r.meta)) || added.has(itemId(r.meta))) && !profile?.hidden.includes(itemId(r.meta)) && (!type || r.meta.mediaType === type) && (!genre || r.meta.genres.includes(genre)))
  const [lead, ...others] = picks, groups = type || genre ? [] : rows(others), { at, bar, part } = useParts('Suggestions', groups.map(([title]) => title))
  if (!items || !profile) return <Loading />
  const liked = [...tasteProfile(items)].filter(([, w]) => w > 0).map(([g]) => g).slice(0, 8)
  const card = (r: Recommendation, w: number, n: number) => { const id = itemId(r.meta); return <SuggestionCard key={id} n={n} meta={r.meta} reason={r.reason} width={w} owned={owned.has(id)} busy={added.has(id) && !owned.has(id)} onAdd={() => void add(r.meta)} /> }
  const on = !!(type || genre), m = lead?.meta, has = !!m && owned.has(itemId(m))
  return (
    <Page tab title="For you" refresh={<RefreshControl refreshing={recs.busy} onRefresh={() => void recs.refresh()} />}
      actions={<><IconBtn icon={Shuffle} label="Pick something for me" onPress={() => openPicker(recs.results)} /><IconBtn icon={SlidersHorizontal} label="Choose a type or genre" filled={on ? 'accent' : undefined} tone={on ? 'onAccent' : 'ink'} onPress={() => setOpen(true)} /></>}>
      {open && <Sheet title="Show me" onClose={() => setOpen(false)} footer={on ? <Btn wide label="Show everything" onPress={() => { setType(''); setGenre('') }} /> : undefined}>
        <View style={{ gap: 8 }}><T weight={600}>Type</T><Chips pad={24} label="Type" value={type} onChange={setType} options={[{ value: '', label: 'All' }, ...MEDIA_TYPES.map(t => ({ value: t, label: TYPE_PLURAL[t] }))]} /></View>
        {!!liked.length && <View style={{ gap: 8 }}><T weight={600}>Genres you love</T><Chips pad={24} label="Genres you love" value={genre} onChange={setGenre} options={[{ value: '', label: 'Any' }, ...liked.map(g => ({ value: g, label: g }))]} /></View>}</Sheet>}
      {!tmdbKey() && type === 'movie' && <Notice text="Movie suggestions need a free TMDB key." action="Add one in Settings" onAction={() => router.push('/settings')} />}
      {!!recs.errors.length && <Notice failed text={recs.errors.join('\n')} action="Try again" onAction={() => void recs.refresh()} />}
      {m ? <Rise><Swap id={itemId(m)}><Flood meta={m} style={{ flexDirection: 'row', gap: 20 }}>
        <Tap accessibilityRole="button" accessibilityLabel={`${m.title}, details`} onPress={() => has ? openTitle(itemId(m)) : openSuggestion(m, lead.reason)}><Poster meta={m} width={136} radius={18} /></Tap>
        <View style={{ flex: 1, justifyContent: 'space-between', gap: 12 }}><View style={{ gap: 8 }}><T as="big" numberOfLines={3}>{m.title}</T><T as="label" numberOfLines={1}>{metaLine(m)}</T><Score value={m.score} /></View>
          <View style={{ flexDirection: 'row', gap: 8 }}>{has ? <Btn small primary label="Open" onPress={() => openTitle(itemId(m))} style={{ flex: 1 }} />
            : <><Btn small primary icon={Plus} label="Add" hint={`Add ${m.title} to ${statusLabel('want', m.mediaType)}`} busy={added.has(itemId(m))} onPress={() => void add(m)} style={{ flex: 1 }} /><IconBtn icon={X} filled="surface" label={`Not for me: ${m.title}`} size={42} onPress={() => turnDown(m)} /></>}</View></View></Flood></Swap></Rise>
        : recs.busy || (!recs.all.length && !recs.errors.length) ? <T tone="muted">Finding things you might love</T> : <Empty title="Nothing here" about="Pull down for a new batch.">{!!(type || genre) && <Btn label="Show everything" onPress={() => { setType(''); setGenre('') }} />}</Empty>}
      {on ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: gap, rowGap: 24 }}>{others.slice(0, 60).map((r, n) => card(r, W, n < 12 ? n : 0))}</View>
        : !!groups.length && <Rise n={2} style={{ gap: 18 }}>{bar}{part(<Shelf>{groups[at][1].map((r, n) => card(r, 128, n))}</Shelf>)}</Rise>}
    </Page>
  )
}
