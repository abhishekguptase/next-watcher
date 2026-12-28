import { Image } from 'expo-image'
import { Plus, Shuffle, UserRound } from '@/ui/icons'
import { useState } from 'react'
import { View } from 'react-native'
import { useItems } from '@lib/hooks'
import { duration, TYPE_PLURAL } from '@lib/labels'
import { unitLabel, unitMinutes } from '@lib/progress'
import { saveProfile, useProfile, type Profile } from '@lib/profile'
import { choose, type Recommendation } from '@lib/recommend'
import { itemId } from '@lib/store'
import { MEDIA_TYPES } from '@lib/types'
import { useColors, useSkin } from '@/theme'
import { Btn, Chips, Field, Link, Meter, Select, Sheet, T } from './base'
import { openSheet } from './host'
import { Swap } from './motion'
import { Flood, metaLine, openTitle, Poster, useAdder } from './titles'

export const framed = (at: number) => ({ left: `${at}%`, top: `${at}%` }) as const

export function Avatar({ profile, size, src = profile?.avatar, at = profile?.avatarAt ?? 50 }: { profile?: Pick<Profile, 'name' | 'username' | 'avatar' | 'avatarAt'>; size: number; src?: string; at?: number }) {
  const c = useColors(), skin = useSkin(), letter = [...(profile?.name || profile?.username || '')][0]
  return <View accessible={false} importantForAccessibility="no-hide-descendants" style={{ width: size, height: size, borderRadius: skin.pill(size), overflow: 'hidden', backgroundColor: c.mark, alignItems: 'center', justifyContent: 'center' }}>
    {src ? <Image source={{ uri: src }} contentFit="cover" contentPosition={framed(at)} style={{ width: size, height: size }} />
      : letter ? <T weight={600} tone="onMark" style={{ fontSize: size * 0.42, lineHeight: size * 0.54 }}>{letter.toUpperCase()}</T> : <UserRound size={size * 0.5} color={c.onMark} />}</View>
}

/** How many titles you want to finish this year. */
export function Goal({ finished, year }: { finished: number; year: number }) {
  const profile = useProfile(), [text, setText] = useState<string>()
  if (!profile) return null
  const { goal } = profile, start = +new Date(year, 0, 1), part = (Date.now() - start) / (+new Date(year + 1, 0, 1) - start), pace = Math.round(finished / Math.max(part, 1 / 52))
  if (text !== undefined) return <View style={{ gap: 10 }}>
    <Field label={`Titles to finish in ${year}`} value={text} onChangeText={setText} keyboardType="number-pad" maxLength={4} placeholder="24" autoFocus />
    <View style={{ flexDirection: 'row', gap: 10 }}><Btn small primary label="Set goal" onPress={() => { void saveProfile({ goal: Math.max(0, Math.floor(Number(text)) || 0) }); setText(undefined) }} /><Btn small label="Cancel" onPress={() => setText(undefined)} /></View></View>
  if (!goal) return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><T as="label" weight={400} style={{ flex: 1 }}>{finished} finished in {year}</T><Btn small label="Set a goal" onPress={() => setText('24')} /></View>
  return <View style={{ gap: 12 }}>
    <T as="label" weight={400}><T as="label" weight={700}>{finished}</T> of {goal} finished</T><Meter height={8} part={finished / goal} />
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T as="small" tone="muted">{finished >= goal ? 'Goal reached' : part > 0.9 ? `${goal - finished} to go before New Year` : pace >= goal ? 'On track to get there' : `At this pace, ${pace} by December`}</T>
      <Link label="Change" hint="Change goal" onPress={() => setText(String(goal))} /></View></View>
}

const TIMES = [{ value: '30', label: 'Half an hour' }, { value: '60', label: 'An hour' }, { value: '9999', label: 'All evening' }]
export const openPicker = (recs: Recommendation[]) => openSheet(close => <Picker recs={recs} close={close} />)
/** For the evenings when choosing takes longer than watching. */
function Picker({ recs, close }: { recs: Recommendation[]; close: () => void }) {
  const items = useItems(), [minutes, setMinutes] = useState('60'), [type, setType] = useState(''), [from, setFrom] = useState('mine'), [turn, setTurn] = useState(0), { add, added } = useAdder()
  if (!items) return null
  const picks = choose(items, recs, { minutes: Number(minutes), type, from: from as 'mine' | 'new' }), pick = picks.length ? picks[turn % picks.length] : undefined, id = pick && itemId(pick.meta)
  const set = (fn: (v: string) => void) => (v: string) => { fn(v); setTurn(0) }
  return (
    <Sheet title="Pick something for me" onClose={close} footer={<Btn wide icon={Shuffle} label="Another one" disabled={picks.length < 2} onPress={() => setTurn(turn + 1)} />}>
      <Chips label="Where from" value={from} onChange={set(setFrom)} options={[{ value: 'mine', label: 'From my list' }, { value: 'new', label: 'Something new' }]} />
      <View style={{ flexDirection: 'row', gap: 10 }}><Select label="I have" value={minutes} onChange={set(setMinutes)} options={TIMES} style={{ flex: 1 }} />
        <Select label="I'm in the mood for" value={type} onChange={set(setType)} options={[{ value: '', label: 'Anything' }, ...MEDIA_TYPES.map(t => ({ value: t, label: TYPE_PLURAL[t] }))]} style={{ flex: 1 }} /></View>
      {pick ? <Swap id={id!}><Flood meta={pick.meta} style={{ flexDirection: 'row', gap: 18 }}><Poster meta={pick.meta} width={112} />
        <View style={{ flex: 1, gap: 6, alignItems: 'flex-start' }}><T as="big" numberOfLines={3}>{pick.meta.title}</T>
          <T as="small" style={{ flex: 1 }}>{pick.item && pick.meta.mediaType !== 'movie' ? unitLabel(pick.item, pick.item.progress + 1) : metaLine(pick.meta)}, {duration(unitMinutes(pick.meta))}</T>
          {pick.item ? <Btn small primary label="Open" onPress={() => { close(); openTitle(pick.item!.id) }} /> : <Btn small primary icon={Plus} label={added.has(id!) ? 'Added' : 'Add to my list'} disabled={added.has(id!)} onPress={() => void add(pick.meta)} />}</View></Flood></Swap>
        : <T tone="muted">Nothing fits. Give it more time, or choose Anything.</T>}
    </Sheet>
  )
}
