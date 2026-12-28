import { router, useLocalSearchParams } from 'expo-router'
import * as Linking from 'expo-linking'
import { Check, Ellipsis, ExternalLink, Heart, Minus, Plus, RefreshCw, Share2, Trash2 } from '@/ui/icons'
import { useEffect, useRef, useState } from 'react'
import { View } from 'react-native'
import { useCollections, useItem } from '@lib/hooks'
import { leftLabel } from '@lib/labels'
import { absolute, fraction, isReading, locate, unitLabel } from '@lib/progress'
import { fullDetails } from '@lib/providers'
import { applyMeta } from '@lib/releases'
import { createCollection, setProgress, toggleInCollection, updateItem } from '@lib/store'
import type { Item, Status } from '@lib/types'
import { openLibrary } from '@/browse'
import { useColors, useSkin } from '@/theme'
import { Btn, CheckRow, Chips, Empty, Field, IconBtn, Link, Loading, Meter, Page, Panel, Select, T, useParts } from '@/ui/base'
import { openActions, toast, toastError } from '@/ui/host'
import { Change, Rise, Tap } from '@/ui/motion'
import { changeStatus, Flood, love, metaLine, nextUp, Poster, removeTitle, Score, shareTitle, statusOptions } from '@/ui/titles'

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
/** Beyond this many, tapping through a grid is slower than typing the number. */
const GRID_LIMIT = 60

/** Saves when you're done typing, so 143 doesn't log chapters 1 and 14. */
function NumberField({ label, value, onSave }: { label: string; value: number; onSave: (n: number) => void }) {
  const [text, setText] = useState(String(value))
  useEffect(() => setText(String(value)), [value])
  const save = () => { const n = Math.floor(Number(text)); if (text.trim() && Number.isFinite(n) && n >= 0) { if (n !== value) onSave(n) } else setText(String(value)) }
  return <Field label={label} value={text} onChangeText={setText} keyboardType="number-pad" returnKeyType="done" selectTextOnFocus onBlur={save} onSubmitEditing={save} right={text !== String(value) ? <Btn small label="Save" onPress={save} style={{ marginRight: 8 }} /> : undefined} />
}

function Progress({ item }: { item: Item }) {
  const c = useColors(), skin = useSkin(), reading = isReading(item.mediaType), at = locate(item.seasons, Math.min(item.progress + 1, item.total ?? Infinity)).season ?? 1, [viewing, setViewing] = useState(at)
  useEffect(() => setViewing(at), [at])
  const save = (n: number) => void setProgress(item.id, n), count = item.seasons ? item.seasons[viewing - 1] : item.total, start = item.seasons ? absolute(item.seasons, viewing, 0) : 0
  const grid = !reading && count != null && count <= GRID_LIMIT
  return (
    <Panel><View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><View style={{ flex: 1 }}><Change id={item.progress}><T as="big">{item.progress ? unitLabel(item, item.progress) : 'Not started'}</T></Change>{!!leftLabel(item) && <T as="label" weight={400} tone="muted">{leftLabel(item)}</T>}</View>
      {!!item.progress && <IconBtn icon={Minus} label="Go back one" filled="btn" onPress={() => save(item.progress - 1)} />}</View>
      {!!item.total && <Meter height={8} part={fraction(item) ?? 0} />}
      {item.timesCompleted > (item.status === 'again' ? 0 : 1) && <T as="small" tone="muted">Finished {item.timesCompleted} {item.timesCompleted === 1 ? 'time' : 'times'}</T>}
      {item.seasons && item.seasons.length > 1 && <Chips pad={20} label="Season" value={String(viewing)} onChange={v => setViewing(Number(v))} options={item.seasons.map((_, i) => ({ value: String(i + 1), label: `Season ${i + 1}` }))} />}
      {grid ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 9 }}>{Array.from({ length: count }, (_, i) => {
        const n = start + i + 1, on = n <= item.progress
        return <Tap key={n} give={.85} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`Episode ${i + 1}`} onPress={() => save(n === item.progress ? n - 1 : n)}
          style={{ width: 46, height: 46, borderRadius: skin.r(14), alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.accent : c.btn }}><T as="label" weight={600} tone={on ? 'onAccent' : 'ink'}>{i + 1}</T></Tap>
      })}</View>
        : <NumberField label={reading ? 'Last chapter read' : 'Last episode watched'} value={Math.max(0, Math.min(item.progress - start, item.seasons ? count! : Infinity))} onSave={n => save(start + Math.min(n, item.seasons ? count! : n))} />}
    </Panel>
  )
}

/** Saves itself shortly after typing stops, on leaving the field, and on leaving the page. */
function AutoText({ label, value, placeholder, onSave }: { label: string; value: string; placeholder: string; onSave: (v: string) => Promise<unknown> }) {
  const [draft, setDraft] = useState<string>(), [state, setState] = useState<'saved' | 'failed'>(), latest = useRef({ draft, value, onSave })
  latest.current = { draft, value, onSave }
  const save = async () => { const now = latest.current; if (now.draft === undefined || now.draft === now.value) return; try { await now.onSave(now.draft); setState('saved') } catch { setState('failed') } }
  useEffect(() => { const t = setTimeout(save, 900); return () => clearTimeout(t) }, [draft])
  useEffect(() => () => { void save() }, [])
  // Until you type, show whatever is stored, so an edit synced from another device appears.
  return <Field area label={label} value={draft ?? value} placeholder={placeholder} hint={state === 'saved' && (draft ?? value) === value ? 'Saved' : undefined} error={state === 'failed' ? "Couldn't save" : undefined}
    onChangeText={v => { setDraft(v); setState(undefined) }} onBlur={() => void save().then(() => setDraft(d => d === latest.current.value ? undefined : d))} />
}

function Journal({ item }: { item: Item }) {
  const c = useColors(), skin = useSkin()
  return <Panel title="Your rating">
    <View accessibilityRole="radiogroup" accessibilityLabel="Rating out of 10" style={{ flexDirection: 'row', gap: 4 }}>{Array.from({ length: 10 }, (_, i) => i + 1).map(n => { const under = n <= (item.rating ?? 0)
      return <Tap key={n} give={.8} accessibilityRole="radio" accessibilityState={{ checked: item.rating === n }} accessibilityLabel={`${n} out of 10`} onPress={() => void updateItem(item.id, { rating: item.rating === n ? undefined : n })}
        style={{ flex: 1, height: 46, borderRadius: skin.r(11), alignItems: 'center', justifyContent: 'center', backgroundColor: item.rating === n ? c.accent : under ? c.mark : c.btn }}><T as="label" weight={600} tone={item.rating === n ? 'onAccent' : under ? 'onMark' : 'ink'} maxFontSizeMultiplier={1.1}>{n}</T></Tap> })}</View>
    <AutoText label="Review" value={item.review ?? ''} placeholder="What stayed with you?" onSave={review => updateItem(item.id, { review })} />
    <AutoText label="Notes" value={item.notes ?? ''} placeholder="Only you see these" onSave={notes => updateItem(item.id, { notes })} />
  </Panel>
}

function Lists({ item }: { item: Item }) {
  const lists = useCollections() ?? [], [name, setName] = useState(''), create = () => { if (name.trim()) { void createCollection(name.trim(), [item.id]).catch(toastError); setName('') } }
  return <Panel title="Collections">{!!lists.length && <View>{lists.map(x => <CheckRow key={x.id} label={x.name} on={x.itemIds.includes(item.id)} onPress={() => void toggleInCollection(x.id, item.id)} />)}</View>}
    <Field label="New collection" value={name} maxLength={100} onChangeText={setName} returnKeyType="done" onSubmitEditing={create} right={name.trim() ? <Btn small icon={Plus} label="Create" onPress={create} style={{ marginRight: 8 }} /> : undefined} /></Panel>
}

export default function Title() {
  const id = useLocalSearchParams<{ id: string }>().id, item = useItem(id), c = useColors(), [busy, setBusy] = useState(false), [more, setMore] = useState(false)
  const movie = item?.mediaType === 'movie', { at, bar, part } = useParts('Sections', [!movie && 'Progress', 'Review', 'About'])
  if (item === undefined) return <Loading />
  if (!item) return <Page><Empty title="This title isn't in your library"><Btn primary label="Open library" onPress={() => { router.back(); openLibrary() }} /></Empty></Page>
  const refresh = async () => { setBusy(true); try { const m = await fullDetails(item); if (m) await applyMeta(item, m); toast('Details updated') } catch (e) { toastError(e) } finally { setBusy(false) } }
  const n = nextUp(item), menu = () => openActions(item.title, [
    item.source !== 'manual' && { label: 'Update details', icon: RefreshCw, onPress: () => void refresh() }, !!item.url && { label: 'View source', icon: ExternalLink, onPress: () => void Linking.openURL(item.url!) },
    { label: 'Share', icon: Share2, onPress: () => shareTitle(item) }, { label: 'Remove from library', icon: Trash2, danger: true, onPress: () => removeTitle(item, () => router.back()) }])
  return (
    <Page late title={item.title} footer={n.more ? <Btn wide primary icon={Check} label={movie ? 'Mark watched' : `Mark ${n.next} ${n.verb}`} onPress={n.mark} /> : undefined}
      actions={<><IconBtn icon={Heart} label="Favourite" selected={item.favourite} fill={item.favourite} tone={item.favourite ? 'accent' : 'ink'} onPress={() => love(item, !item.favourite)} /><IconBtn icon={Ellipsis} label="More" busy={busy} onPress={menu} /></>}>
      <Rise style={{ marginTop: 74 }}><Flood meta={item} style={{ alignItems: 'center', gap: 14, paddingBottom: 24 }}>
        <View style={{ marginTop: -94, boxShadow: '0 18px 32px -14px #0b173580' }}><Poster meta={item} big width={164} radius={20} /></View>
        <View style={{ alignItems: 'center', gap: 6 }}><T as="big" center numberOfLines={3}>{item.title}</T><View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}><T as="label" weight={400}>{metaLine(item)}</T><Score value={item.score} /></View></View>
        <Select compact label="Status" value={item.status} options={statusOptions(item.mediaType)} onChange={s => void changeStatus(item, s as Status).catch(toastError)} style={{ backgroundColor: c.surface }} />
      </Flood></Rise>
      <Rise n={2} style={{ gap: 18 }}>{bar}{part(<>
        {at === 0 && !movie && <Progress item={item} />}{at === 1 && <Journal item={item} />}
        {at === 2 && <>{(!!item.description || !!item.genres.length) && <Panel>
          {item.description && <><T numberOfLines={more ? undefined : 5}>{item.description}</T>{item.description.length > 220 && <Link label={more ? 'Show less' : 'Read more'} onPress={() => setMore(!more)} />}</>}
          {!!item.genres.length && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{item.genres.slice(0, 6).map(g => <Btn small key={g} label={g} hint={`${g} in your library`} onPress={() => { router.dismissAll(); openLibrary({ genre: g }) }} />)}</View>}</Panel>}
          {!movie && <Panel title="Release day"><Select label="Release day" value={String(item.releaseDay ?? '')} onChange={v => void updateItem(item.id, { releaseDay: v === '' ? undefined : Number(v) })} options={[{ value: '', label: 'No fixed day' }, ...WEEKDAYS.map((d, i) => ({ value: String(i), label: `Every ${d}` }))]} /></Panel>}<Lists item={item} /></>}</>)}
      </Rise>
    </Page>
  )
}
