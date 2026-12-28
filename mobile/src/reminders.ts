import * as Notifications from 'expo-notifications'
import { db } from '@lib/db'
import { localReleases } from '@lib/releases'
import { saveSettings, settings } from '@lib/settings'
import { store } from '@/platform/db'
import { plan } from './plan'

const CHANNEL = 'releases', DAYS = 30

Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }) })

let last = '', queue: Promise<void> = Promise.resolve()
/** Makes the phone's waiting notifications match the library. */
export const updateReminders = () => queue = queue.then(async () => {
  const now = Date.now(), until = now + DAYS * 86400_000
  let wanted: ReturnType<typeof plan> = []
  if (settings().reminders) {
    const items = await db.items.toArray()
    const today = new Date(now).setHours(0, 0, 0, 0)
    wanted = plan(items, [...await db.releases.where('at').between(today, until).toArray(), ...localReleases(items, today, until)], now)
  }
  const key = JSON.stringify(wanted)
  if (key === last) return
  await Notifications.cancelAllScheduledNotificationsAsync()
  for (const r of wanted) await Notifications.scheduleNotificationAsync({
    identifier: r.id, content: { title: r.title, body: r.body, data: { itemId: r.itemId } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.at, channelId: CHANNEL },
  })
  last = key
}).catch(e => { console.warn('Reminders', e) })

let timer: ReturnType<typeof setTimeout>
/** Keeps them right as the library and release dates change. */
export function startReminders() {
  void updateReminders()
  return store.subscribe(() => { clearTimeout(timer); timer = setTimeout(updateReminders, 3000) })
}

/** Asks for permission if needed. False when the phone's settings say no. */
export async function turnReminders(on: boolean) {
  if (on) {
    await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'New episodes and releases', importance: Notifications.AndroidImportance.DEFAULT })
    if (!(await Notifications.requestPermissionsAsync()).granted) return false
  }
  saveSettings({ reminders: on })
  await updateReminders()
  return true
}
