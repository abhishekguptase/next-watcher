import * as DocumentPicker from 'expo-document-picker'
import { File, Paths } from 'expo-file-system'
import * as Linking from 'expo-linking'
import { router } from 'expo-router'
import * as Sharing from 'expo-sharing'
import { Bell, FolderInput, Palette, Share } from '@/ui/icons'
import { useState } from 'react'
import { Switch, View } from 'react-native'
import { useCloud } from '@lib/cloud'
import { saveProfile, useProfile } from '@lib/profile'
import { saveSettings, useSettings } from '@lib/settings'
import { exportBackup, importBackup } from '@lib/store'
import { env } from '@/platform/env'
import { turnReminders } from '@/reminders'
import { useColors } from '@/theme'
import { Btn, Field, Link, Page, Panel, T, useParts } from '@/ui/base'
import { toast, toastError } from '@/ui/host'
import { ThemeChips } from './appearance'

async function saveBackup() {
  const file = new File(Paths.cache, `next-watcher-backup-${new Date().toISOString().slice(0, 10)}.json`)
  if (file.exists) file.delete()
  file.create()
  file.write(await exportBackup())
  try { await Sharing.shareAsync(file.uri, { mimeType: 'application/json', UTI: 'public.json', dialogTitle: 'Save your backup' }) } finally { if (file.exists && process.env.EXPO_OS === 'ios') file.delete() }
}
async function restore() {
  const picked = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'application/octet-stream', 'text/plain'], copyToCacheDirectory: true }), asset = picked.assets?.[0]
  if (!asset) return
  const file = new File(asset.uri)
  try { toast(`Backup restored: ${await importBackup(await file.text())} records updated`) } finally { if (file.exists) file.delete() }
}

function YourName() {
  const me = useProfile(), [name, setName] = useState<string>()
  if (!me) return null
  const text = (name ?? me.name).trim()
  return <Panel title="Your name" about="Used in your greeting."><Field label="Your name" placeholder="Sam Rivera" maxLength={60} autoComplete="name" value={name ?? me.name} onChangeText={setName} />
    {text !== me.name && <Btn primary label="Save name" onPress={() => void saveProfile({ name: text }).then(() => { setName(undefined); toast(text ? 'Name saved' : 'Name removed') }, toastError)} />}</Panel>
}

export default function Settings() {
  const { session } = useCloud(), s = useSettings(), c = useColors(), [key, setKey] = useState(s.tmdbKey), { at, bar } = useParts('Settings', ['General', 'Movies', 'Backup', 'Credits'])
  const remind = async (on: boolean) => { try { if (!await turnReminders(on)) toast("Notifications are off for this app. Turn them on in your phone's settings, then try again.", undefined, true) } catch (e) { toastError(e) } }
  return (
    <Page>{bar}
      {at === 0 && <>{!session && <YourName />}
        <Panel title="Reminders" about="A notification when a new episode of something you're watching comes out, or a movie on your list." right={<Switch accessibilityLabel="Reminders" value={s.reminders} onValueChange={v => void remind(v)} trackColor={{ true: c.accent, false: c.track }} thumbColor={s.reminders ? c.onAccent : '#ffffff'} />}>
          {s.reminders && <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Bell size={16} color={c.muted} /><T as="small" tone="muted" style={{ flex: 1 }}>When only the day is known, it arrives at 9 in the morning.</T></View>}</Panel>
        <Panel title="Appearance" about="Match your phone, or choose light or dark."><ThemeChips /><Btn icon={Palette} label="Colours and font" onPress={() => router.push('/appearance')} /></Panel></>}
      {at === 1 && <Panel title="Movie search" about={`Movies come from TMDB. ${env.tmdbKey ? 'This app already has a key, so you only need this to use your own.' : 'It needs a free key.'}`}>
        <Field label={env.tmdbKey ? 'Your own key (optional)' : 'Paste your key'} value={key} onChangeText={setKey} secureTextEntry autoCapitalize="none" autoCorrect={false} hint="Your key is stored only on this phone." />
        <Btn primary label="Save key" disabled={key.trim() === s.tmdbKey} onPress={() => { saveSettings({ tmdbKey: key.trim() }); toast(key.trim() ? 'Key saved' : env.tmdbKey ? "Using the app's own key" : 'Key removed') }} />
        <Link label="Get a key" onPress={() => void Linking.openURL('https://www.themoviedb.org/settings/api')} /></Panel>}
      {at === 2 && <Panel title="Backup" about="Save your library and profile to a file, or restore one, such as a backup from the website.">
        <Btn icon={Share} label="Save backup" onPress={() => void saveBackup().catch(toastError)} /><Btn icon={FolderInput} label="Restore backup" onPress={() => void restore().catch(toastError)} />
        <T as="small" tone="muted">Restoring merges with what's here and keeps the newer copy of each title.</T></Panel>}
      {at === 3 && <Panel title="Credits"><T as="label" weight={400}>TV data from TVmaze (CC BY-SA). Anime, manga and manhwa data from AniList.</T><T as="label" weight={400}>This product uses the TMDB API but is not endorsed or certified by TMDB.</T>
        <View style={{ flexDirection: 'row', gap: 20 }}><Link label="TVmaze" onPress={() => void Linking.openURL('https://www.tvmaze.com')} /><Link label="AniList" onPress={() => void Linking.openURL('https://anilist.co')} /><Link label="TMDB" onPress={() => void Linking.openURL('https://www.themoviedb.org')} /></View></Panel>}
    </Page>
  )
}
