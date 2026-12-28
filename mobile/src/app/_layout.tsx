import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular'
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium'
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold'
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold'
import { useFonts } from 'expo-font'
import { useLinkingURL } from 'expo-linking'
import * as Notifications from 'expo-notifications'
import { router, Stack } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import * as SystemUI from 'expo-system-ui'
import { useEffect } from 'react'
import { View } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { startCloud, supabase, useCloud } from '@lib/cloud'
import { useItems } from '@lib/hooks'
import { refreshReleases } from '@lib/releases'
import { applyTheme, useSettings } from '@lib/settings'
import { startReminders } from '@/reminders'
import { useColors, useDark } from '@/theme'
import { useFace } from '@/ui/base'
import { Host, toast } from '@/ui/host'

void SplashScreen.preventAutoHideAsync()
applyTheme()
startCloud()
void refreshReleases()

// Opened straight from a notification, a title still has the app behind it.
export const unstable_settings = { anchor: '(tabs)' }

export default function Root() {
  const [fonts, failed] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold })
  const items = useItems(), cloud = useCloud(), { guest } = useSettings(), c = useColors(), dark = useDark(), face = useFace(600)
  const ready = (fonts || !!failed) && !!items && cloud.ready
  // A new phone starts at the login page. One that already holds a library never gets locked out of it.
  const outside = cloud.recovering || (!items?.length && !guest && !cloud.session)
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
  const modal = { presentation: 'modal' as const }
  return (
    <GestureHandlerRootView style={{ flex: 1 }}><View style={{ flex: 1, backgroundColor: c.bg }}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack screenOptions={{
        headerStyle: { backgroundColor: c.bg }, headerTintColor: c.ink, headerTitleStyle: { ...face, fontSize: 18 }, headerShadowVisible: false,
        headerBackButtonDisplayMode: 'minimal', contentStyle: { backgroundColor: c.bg },
      }}>
        <Stack.Protected guard={outside}><Stack.Screen name="login" options={{ headerShown: false, animation: 'fade' }} /></Stack.Protected>
        <Stack.Protected guard={!outside}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Next Watcher' }} />
          <Stack.Screen name="account" options={{ headerShown: false, ...modal }} />
          <Stack.Screen name="find" options={{ title: 'Find or add a title', ...modal }} />
          <Stack.Screen name="manual" options={{ title: 'Add a title by hand', ...modal }} />
          <Stack.Screen name="title/[id]" options={{ title: '' }} />
          <Stack.Screen name="collections/index" options={{ title: 'Collections' }} />
          <Stack.Screen name="collections/[id]" options={{ title: '' }} />
          <Stack.Screen name="collections/edit" options={{ title: 'Collection', ...modal }} />
          <Stack.Screen name="favourites" options={{ title: 'Favourites' }} />
          <Stack.Screen name="dashboard" options={{ title: 'Dashboard' }} />
          <Stack.Screen name="history" options={{ title: 'History' }} />
          <Stack.Screen name="settings" options={{ title: 'Settings' }} />
          <Stack.Screen name="appearance" options={{ title: 'Appearance' }} />
          <Stack.Screen name="profile/index" options={{ title: 'Profile' }} />
          <Stack.Screen name="profile/edit" options={{ title: 'Edit profile', ...modal }} />
          <Stack.Screen name="profile/password" options={{ title: 'Change password', ...modal }} />
        </Stack.Protected>
      </Stack>
      <Host />
    </View></GestureHandlerRootView>
  )
}
