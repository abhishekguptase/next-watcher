import { Image } from 'expo-image'
import { router, Stack } from 'expo-router'
import { AtSign, Award, BadgeCheck, CalendarDays, Camera, CloudAlert, Cloud, CloudCheck, CloudOff, Flame, Hourglass, ImagePlus, KeyRound, LogOut, Mail, MapPin, Pencil, PenLine, RefreshCw, Repeat, Shapes, Trash2, type LucideIcon } from '@/ui/icons'
import { Pressable, View } from 'react-native'
import { explain, syncNow, useCloud } from '@lib/cloud'
import { useEvents, useItems } from '@lib/hooks'
import { duration, eventLabel, shortDay, TYPE_PLURAL } from '@lib/labels'
import { unitMinutes, unitsConsumed } from '@lib/progress'
import { saveProfile, useProfile, type Profile as Me } from '@lib/profile'
import { tasteProfile } from '@lib/recommend'
import { milestones, streaks } from '@lib/stats'
import { MEDIA_TYPES } from '@lib/types'
import { openLibrary } from '@/browse'
import { choosePicture } from '@/pictures'
import { useColors } from '@/theme'
import { Btn, IconBtn, Link, Loading, Meter, Notice, Page, Panel, T, useParts } from '@/ui/base'
import { openActions, toast, toastError } from '@/ui/host'
import { Avatar, framed } from '@/ui/personal'
import { openTitle, TitleRow } from '@/ui/titles'
import { askLogOut } from '../(tabs)/more'

/** Changes a picture on the spot, with a way back. */
async function swap(me: Me, kind: 'avatar' | 'banner', choose = true) {
  try {
    const src = choose ? await choosePicture(kind === 'avatar' ? 512 : 1600) : undefined, was = { src: me[kind], at: me[`${kind}At`] }
    if (choose && !src) return
    const set = (v: string | undefined, at: number) => saveProfile(kind === 'avatar' ? { avatar: v, avatarAt: at } : { banner: v, bannerAt: at })
    await set(src, 50)
    toast(`${kind === 'avatar' ? 'Profile picture' : 'Banner'} ${src ? 'changed' : 'removed'}`, () => void set(was.src, was.at))
  } catch (e) { toastError(e) }
}
const picture = (me: Me, kind: 'avatar' | 'banner') => () => me[kind] ? openActions(kind === 'avatar' ? 'Profile picture' : 'Banner', [
  { label: 'Choose another', icon: ImagePlus, onPress: () => void swap(me, kind) }, { label: 'Remove', icon: Trash2, danger: true, onPress: () => void swap(me, kind, false) }]) : void swap(me, kind)

const Fact = ({ icon: Icon, text }: { icon: LucideIcon; text: string }) => { const c = useColors(); return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><Icon size={14} color={c.muted} /><T as="small" tone="muted">{text}</T></View> }

function Account() {
  const cloud = useCloud(), c = useColors(), s = cloud.session, state = !s ? 'local' : cloud.syncing ? 'saving' : cloud.error ? 'failed' : cloud.lastSync ? 'saved' : 'waiting', Icon = { local: CloudOff, saving: Cloud, failed: CloudAlert, saved: CloudCheck, waiting: Cloud }[state]
  return <Panel title="Account">
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><Icon size={22} color={state === 'failed' ? c.danger : c.accent} /><View style={{ flex: 1 }} accessibilityLiveRegion="polite"><T as="label" weight={600}>{{ local: 'Only on this phone', saving: 'Saving your library', failed: 'Not saved yet', saved: 'Your library is saved', waiting: 'Waiting to save' }[state]}</T>
      <T as="small" tone="muted">{state === 'local' ? "This copy isn't connected to a cloud account. Save a backup now and then." : state === 'failed' ? explain(cloud.error!) : cloud.lastSync ? `Last saved ${shortDay(cloud.lastSync)} at ${new Date(cloud.lastSync).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}` : 'This only takes a moment.'}</T></View>
      {s && <IconBtn icon={RefreshCw} label="Save now" busy={cloud.syncing} onPress={() => void syncNow()} />}</View>
    {cloud.noProfiles && <Notice failed text="Your library is saved, but your profile isn't yet. Run 0002_profiles.sql in your Supabase project to turn on profiles and usernames." />}
    {s && <><View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><Mail size={18} color={c.muted} /><T as="label" weight={400} numberOfLines={1} style={{ flex: 1 }}>{s.user.email}</T></View>
      <View style={{ flexDirection: 'row', gap: 10 }}><Btn small icon={KeyRound} label="Password" hint="Change password" onPress={() => router.push('/profile/password')} style={{ flex: 1 }} /><Btn small danger icon={LogOut} label="Log out" onPress={() => void askLogOut()} style={{ flex: 1 }} /></View></>}
  </Panel>
}

const ICONS = [Award, Hourglass, Flame, Shapes, PenLine, Repeat]

export default function Profile() {
  const me = useProfile(), items = useItems(), events = useEvents(), c = useColors()
  const reviews = (items ?? []).filter(i => i.review.trim()).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 3), { at, bar } = useParts('Profile', ['Details', 'Library', 'Activity', !!reviews.length && 'Reviews'])
  if (!me || !items || !events) return <Loading />
  const now = Date.now(), { best } = streaks(events, now), edit = () => router.push('/profile/edit'), known = new Map(items.map(i => [i.id, i])), minutes = items.reduce((s, i) => s + unitsConsumed(i) * unitMinutes(i), 0)
  const taste = [...tasteProfile(items)].filter(([, w]) => w > 0).slice(0, 6), recent = events.filter(e => known.has(e.itemId)).slice(0, 4), since = Math.min(me.since ?? now, ...items.map(i => i.addedAt)), finished = items.filter(i => i.timesCompleted > 0).length
  const stats = [[String(items.length), items.length === 1 ? 'Title' : 'Titles'], [String(finished), 'Finished'], [duration(minutes), 'Time spent'], [`${best} ${best === 1 ? 'day' : 'days'}`, 'Best streak']]
  const details = [['Full name', me.name], ['Location', me.location], ['Languages', me.languages.join(', ')], ['About you', me.bio]], browse = (patch: Parameters<typeof openLibrary>[0]) => { router.dismissAll(); openLibrary(patch) }
  return (
    <Page><Stack.Screen options={{ headerRight: () => <IconBtn icon={Pencil} label="Edit profile" onPress={edit} /> }} />
      <View style={{ borderRadius: 24, overflow: 'hidden', backgroundColor: c.surface }}>
        <Pressable accessibilityRole="button" accessibilityLabel={me.banner ? 'Change banner' : 'Add a banner image'} onPress={picture(me, 'banner')} style={{ height: 116, backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center' }}>
          {me.banner ? <Image source={{ uri: me.banner }} contentFit="cover" contentPosition={framed(me.bannerAt)} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }} /> : <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Camera size={20} color={c.muted} /><T as="label" tone="muted">Add an image</T></View>}</Pressable>
        <View style={{ paddingHorizontal: 18, paddingBottom: 18, gap: 14 }}>
          <View style={{ flexDirection: 'row', gap: 14, alignItems: 'flex-end' }}><Pressable accessibilityRole="button" accessibilityLabel="Change profile picture" onPress={picture(me, 'avatar')} style={{ marginTop: -36, borderRadius: 48, borderWidth: 4, borderColor: c.surface }}><Avatar profile={me} size={80} />
            <View style={{ position: 'absolute', right: -2, bottom: -2, width: 28, height: 28, borderRadius: 14, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}><Camera size={15} color={c.onAccent} /></View></Pressable>
            <View style={{ flex: 1, paddingTop: 10 }}><T as="big" numberOfLines={1}>{me.name || me.username || 'Your profile'}</T><View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 12 }}>{me.username && <Fact icon={AtSign} text={me.username} />}{!!me.location && <Fact icon={MapPin} text={me.location} />}<Fact icon={CalendarDays} text={`Joined ${new Date(since).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}`} /></View></View></View>
          <View style={{ flexDirection: 'row' }}>{stats.map(([n, l]) => <View key={l} accessible style={{ flex: 1, alignItems: 'center' }}><T as="label" weight={700} numberOfLines={1} adjustsFontSizeToFit>{n}</T><T as="tiny" weight={400} tone="muted">{l}</T></View>)}</View></View>
      </View>
      {bar}
      {at === 0 && <><Panel title="Personal details" about="Shown on your profile only." right={<Link label="Edit" hint="Edit personal details" onPress={edit} />}>{details.map(([l, v]) => <View key={l} style={{ flexDirection: 'row', gap: 12 }}><T as="label" weight={400} tone="muted" style={{ width: 88 }}>{l}</T>{v ? <T as="label" style={{ flex: 1 }}>{v}</T> : <Link label="Add" hint={`Add ${l.toLowerCase()}`} onPress={edit} />}</View>)}</Panel><Account /></>}
      {at === 1 && <><Panel title="Your library" about={`${items.length} ${items.length === 1 ? 'title' : 'titles'}, ${finished} finished`} right={<Link label="Open" hint="Open library" onPress={() => browse({})} />}>{MEDIA_TYPES.map(type => { const all = items.filter(i => i.mediaType === type), done = all.filter(i => i.timesCompleted > 0).length
        return <Pressable key={type} accessibilityRole="link" accessibilityLabel={`${TYPE_PLURAL[type]}, ${done} of ${all.length} finished`} disabled={!all.length} onPress={() => browse({ type })} style={{ gap: 6 }}><View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T as="label">{TYPE_PLURAL[type]}</T><T as="small" tone="muted">{all.length ? `${done} of ${all.length} finished` : 'None yet'}</T></View><Meter part={all.length ? done / all.length : 0} /></Pressable> })}</Panel>
        <Panel title="Your taste">{taste.length ? taste.map(([g, w]) => <Pressable key={g} accessibilityRole="link" accessibilityLabel={`${g} in your library`} onPress={() => browse({ genre: g })} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><T as="label" numberOfLines={1} style={{ width: 110 }}>{g}</T><View style={{ flex: 1 }}><Meter part={w / taste[0][1]} /></View></Pressable>) : <T tone="muted">Rate a few titles and your favourite genres will show here.</T>}</Panel></>}
      {at === 2 && <><Panel title="Lately" right={<Link label="History" onPress={() => router.push('/history')} />}>{recent.length ? <View>{recent.map(e => { const i = known.get(e.itemId)!; return <TitleRow key={e.id} meta={i} line={`${eventLabel(e, i)}, ${shortDay(e.at)}`} onPress={() => openTitle(i.id)} /> })}</View> : <T tone="muted">What you watch and read will be listed here.</T>}</Panel>
        <Panel title="Milestones">{milestones(items, events, now).map((m, n) => { const done = m.now >= m.need, Icon = done ? BadgeCheck : ICONS[n]
          return <View key={m.name} accessible style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><Icon size={22} color={done ? c.accent : c.muted} /><View style={{ flex: 1, gap: 5 }}><View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}><T as="label" numberOfLines={1} style={{ flex: 1 }}>{m.about}</T><T as="small" tone="muted">{done ? 'Done' : `${m.now} of ${m.need}`}</T></View><Meter part={m.now / m.need} /></View></View> })}</Panel></>}
      {at === 3 && <Panel title="In your words">{reviews.map(i => <View key={i.id}><TitleRow meta={i} line={i.rating ? `${i.rating} out of 10` : 'Not rated'} onPress={() => openTitle(i.id)} /><T as="label" weight={400} tone="muted">{i.review}</T></View>)}</Panel>}
    </Page>
  )
}
