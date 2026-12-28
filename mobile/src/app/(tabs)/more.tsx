import { router, type Href } from 'expo-router'
import { ChartNoAxesColumn, ChevronRight, CloudAlert, CloudCheck, GalleryVerticalEnd, Heart, History, LogOut, Moon, Palette, Settings, type LucideIcon } from '@/ui/icons'
import type { ReactNode } from 'react'
import { Switch, View } from 'react-native'
import { logOut, supabase, syncNow, useCloud } from '@lib/cloud'
import { useProfile } from '@lib/profile'
import { saveSettings } from '@lib/settings'
import { clearDevice, unsyncedCount } from '@lib/sync'
import { useColors, useDark } from '@/theme'
import { Loading, Notice, Page, Panel, T } from '@/ui/base'
import { confirm, toast } from '@/ui/host'
import { Rise, Tap } from '@/ui/motion'
import { Avatar } from '@/ui/personal'

export function Row({ icon: Icon, label, note, onPress, right, danger }: { icon: LucideIcon; label: string; note?: string; onPress?: () => void; right?: ReactNode; danger?: boolean }) {
  const c = useColors()
  return <Tap give={.98} accessibilityRole={onPress ? 'button' : undefined} accessible={!!onPress} disabled={!onPress} onPress={onPress} style={{ minHeight: 60, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 16 }}>
    <Icon size={21} color={danger ? c.danger : c.muted} /><T weight={500} tone={danger ? 'danger' : 'ink'} style={{ flex: 1 }}>{label}</T>{note && <T as="small" tone="muted">{note}</T>}{right ?? (!danger && <ChevronRight size={18} color={c.control} />)}</Tap>
}

/** A place to go, as a square you can't miss. */
function Tile({ icon: Icon, label, onPress }: { icon: LucideIcon; label: string; onPress: () => void }) {
  const c = useColors()
  return <Tap accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ flexBasis: '47%', flexGrow: 1 }}><Panel style={{ gap: 26 }}><Icon size={24} color={c.accent} strokeWidth={2} /><T weight={600}>{label}</T></Panel></Tap>
}

export async function askLogOut() {
  await syncNow()
  const left = await unsyncedCount()
  confirm('Log out?', left ? `${left} ${left === 1 ? "change hasn't" : "changes haven't"} been saved to the cloud and will be lost. Reconnect first to keep them.`
    : 'Your library and profile are safe in the cloud. They will be removed from this phone until you log in again.', 'Log out', async () => { saveSettings({ guest: false }); await logOut(); toast('Logged out') }, !!left)
}

export default function More() {
  const c = useColors(), dark = useDark(), cloud = useCloud(), me = useProfile()
  if (!me) return <Loading />
  const go = (to: Href) => () => router.push(to), guest = !!supabase && !cloud.session, trouble = !!cloud.session && (!!cloud.error || cloud.noProfiles)
  const State = trouble ? CloudAlert : CloudCheck, box = { padding: 0, paddingVertical: 6, gap: 0 } as const
  return (
    <Page tab title="More" gap={16}>
      {cloud.otherAccount && <Notice failed text="This phone holds a library from another account. To use this account here, clear it first. Anything the other account hadn't saved to the cloud will be lost." action="Clear this phone and continue"
        onAction={() => confirm('Clear this phone?', "The other account's library will be removed from this phone.", 'Clear', async () => { await clearDevice(); await syncNow() })} />}
      <Rise><Tap give={.98} accessibilityRole="button" accessibilityLabel={guest ? 'Log in or sign up' : `Profile: ${me.name || me.username || 'add your name'}`} onPress={go(guest ? '/account' : '/profile')}>
        <Panel style={{ flexDirection: 'row', alignItems: 'center' }}><Avatar profile={guest ? undefined : me} size={54} />
          <View style={{ flex: 1 }}><T as="head" numberOfLines={1}>{guest ? 'Log in or sign up' : me.name || me.username || 'Add your name'}</T><T as="small" tone="muted">{guest ? 'Keep your library on every device' : trouble ? 'Not fully saved' : me.username ? `@${me.username}` : cloud.session ? 'Logged in' : 'This phone only'}</T></View>
          {cloud.session && <State size={20} color={trouble ? c.danger : c.accent} />}<ChevronRight size={20} color={c.control} /></Panel></Tap></Rise>
      <Rise n={1} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}><Tile icon={ChartNoAxesColumn} label="Dashboard" onPress={go('/dashboard')} /><Tile icon={GalleryVerticalEnd} label="Collections" onPress={go('/collections')} />
        <Tile icon={Heart} label="Favourites" onPress={go('/favourites')} /><Tile icon={History} label="History" onPress={go('/history')} /></Rise>
      <Rise n={3}><Panel style={box}>
        <Row icon={Moon} label="Dark mode" right={<Switch accessibilityLabel="Dark mode" value={dark} onValueChange={v => saveSettings({ theme: v ? 'dark' : 'light' })} trackColor={{ true: c.accent, false: c.track }} thumbColor={dark ? c.onAccent : '#ffffff'} />} />
        <Row icon={Palette} label="Appearance" onPress={go('/appearance')} /><Row icon={Settings} label="Settings" onPress={go('/settings')} />
        {cloud.session && <Row icon={LogOut} danger label="Log out" onPress={() => void askLogOut()} />}</Panel></Rise>
    </Page>
  )
}
