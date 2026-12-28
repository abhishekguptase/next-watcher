import { useLinkingURL } from 'expo-linking'
import * as Notifications from 'expo-notifications'
import { router, Stack } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import * as SystemUI from 'expo-system-ui'
import { NavigationBar } from 'expo-navigation-bar'
import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { startCloud, supabase, useCloud } from '@lib/cloud'
import { useItems } from '@lib/hooks'
import { refreshReleases } from '@lib/releases'
import { applyTheme, useSettings } from '@lib/settings'
import { startReminders } from '@/reminders'
import { useColors, useDark } from '@/theme'
import { loadFont } from '@/fonts'
import { Host, toast } from '@/ui/host'

void SplashScreen.preventAutoHideAsync()
applyTheme()
startCloud()
void refreshReleases()

// Opened straight from a notification, a title still has the app behind it.
export const unstable_settings = { anchor: '(tabs)' }

export default function Root() {
  const [fonts, setFonts] = useState(false)
  const items = useItems(), cloud = useCloud(), { guest, font } = useSettings(), c = useColors(), dark = useDark()
  const ready = fonts && !!items && cloud.ready
  // A new phone starts at the login page. One that already holds a library never gets locked out of it.
  const outside = cloud.recovering || (!items?.length && !guest && !cloud.session)
  useEffect(() => { void loadFont(font).catch(() => {}).finally(() => setFonts(true)) }, [])
  useEffect(() => { if (ready) void SplashScreen.hideAsync() }, [ready])
  useEffect(() => { void SystemUI.setBackgroundColorAsync(c.bg) }, [c.bg])
  useEffect(() => startReminders(), [])
  const url = useLinkingURL()
  // A link from an email opens the app with a code that stands in for the password, once.
  useEffect(() => {
    const query = new URLSearchParams(url?.startsWith('nextwatcher:') ? url.split('?')[1]?.split('#')[0] : ''), code = query.get('code')
    if (query.get('error_description')) toast('That link has expired or was already used. Ask for a new one.', undefined, true)
    else if (code) void supabase?.auth.exchangeCodeForSession(code).then(({ error }) => { if (error) toast("That link can't be used here. Open it on the phone that asked for it, or ask for a new one.", undefined, true) })
  }, [url])
  const tapped = Notifications.useLastNotificationResponse(), id = tapped?.notification.request.content.data?.itemId
  useEffect(() => {
    if (!ready || outside || !tapped) return
    Notifications.clearLastNotificationResponse()
    if (typeof id === 'string') router.push({ pathname: '/title/[id]', params: { id } }); else router.navigate('/calendar')
  }, [ready, outside, tapped])
  if (!ready) return null
  const modal = { presentation: 'modal' as const, animation: 'slide_from_bottom' as const }
  return (
    <GestureHandlerRootView style={{ flex: 1 }}><View style={{ flex: 1, backgroundColor: c.bg }}>
      <StatusBar style={dark ? 'light' : 'dark'} /><NavigationBar style={dark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, animation: 'ios_from_right', animationDuration: 320, contentStyle: { backgroundColor: c.bg } }}>
        <Stack.Protected guard={outside}><Stack.Screen name="login" options={{ animation: 'fade' }} /></Stack.Protected>
        <Stack.Protected guard={!outside}>
          <Stack.Screen name="(tabs)" options={{ title: 'Next Watcher', animation: 'fade' }} />
          {['account', 'find', 'manual', 'collections/edit', 'profile/edit', 'profile/password'].map(name => <Stack.Screen key={name} name={name} options={modal} />)}
          {['title/[id]', 'collections/index', 'collections/[id]', 'favourites', 'dashboard', 'history', 'settings', 'appearance', 'profile/index'].map(name => <Stack.Screen key={name} name={name} />)}
        </Stack.Protected>
      </Stack>
      <Host />
    </View></GestureHandlerRootView>
  )
}
