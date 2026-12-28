import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ExpoConfig } from 'expo/config'

/** The website and this app share one .env, at the top of the project. These keys are public by design and end up inside both. */
const file = join(__dirname, '../.env')
const env = Object.fromEntries((existsSync(file) ? readFileSync(file, 'utf8') : '').split(/\r?\n/)
  .flatMap(l => { const m = /^\s*(\w+)\s*=\s*(.*?)\s*$/.exec(l); return m ? [[m[1], m[2].replace(/^(['"])(.*)\1$/, '$2')]] : [] }))
const get = (k: string) => process.env[k] || env[k] || undefined

const config: ExpoConfig = {
  name: 'Next Watcher', slug: 'next-watcher', scheme: 'nextwatcher', version: '1.0.0',
  orientation: 'portrait', userInterfaceStyle: 'automatic', icon: './assets/icon.png',
  ios: { bundleIdentifier: 'app.nextwatcher.mobile', supportsTablet: true },
  android: {
    // Not the web wrapper's ID, so both can be installed while you move over.
    package: 'app.nextwatcher.mobile', versionCode: 1,
    // The database holds the login, which shouldn't travel in a device backup. The library is safe in the account.
    allowBackup: false,
    adaptiveIcon: { foregroundImage: './assets/icon-front.png', monochromeImage: './assets/icon-mono.png', backgroundColor: '#2457d6' },
    blockedPermissions: ['android.permission.RECORD_AUDIO', 'android.permission.CAMERA'],
  },
  plugins: [
    'expo-router', 'expo-font', 'expo-image', 'expo-sqlite', 'expo-sharing', 'expo-status-bar', ['expo-navigation-bar', { enforceContrast: false }],
    ['expo-splash-screen', { image: './assets/splash.png', imageWidth: 160, backgroundColor: '#2457d6' }],
    ['expo-notifications', { icon: './assets/notification.png', color: '#2457d6' }],
    ['expo-image-picker', { cameraPermission: false, microphonePermission: false, photosPermission: 'Choose a profile picture or banner.' }],
  ],
  experiments: { typedRoutes: false },
  extra: { supabaseUrl: get('VITE_SUPABASE_URL'), supabaseKey: get('VITE_SUPABASE_KEY'), tmdbKey: get('VITE_TMDB_KEY') },
}
export default config
