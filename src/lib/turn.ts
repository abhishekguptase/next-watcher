import { flushSync } from 'react-dom'
import { applyTheme, followsDevice, saveSettings, type Theme } from './settings'

let last = 0
/** Changes the colours of the page in one movement: the new ones open as a circle from what was pressed. Only for the web app. */
function turn(change: () => void, from?: Element | null) {
  const root = document.documentElement, mine = ++last, done = () => { if (mine === last) delete root.dataset.turning }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return change()
  if (!document.startViewTransition) {
    // Older browsers fade from one to the other
    root.dataset.turning = 'fade'
    change(); setTimeout(done, 450)
    return
  }
  const box = from?.getBoundingClientRect(), x = box?.width ? box.x + box.width / 2 : innerWidth / 2, y = box?.width ? box.y + box.height / 2 : 0
  root.style.setProperty('--turn-at', `${x}px ${y}px`)
  root.style.setProperty('--turn-size', `${Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))}px`)
  root.dataset.turning = 'circle'
  const t = document.startViewTransition(() => flushSync(change))
  t.ready.catch(() => { /* skipped, as in a tab nobody is looking at: the colours have changed all the same */ })
  t.finished.finally(done)
}

const device = matchMedia('(prefers-color-scheme: dark)')
export function changeTheme(theme: Theme, from?: Element | null) {
  const next = theme === 'system' ? (device.matches ? 'dark' : 'light') : theme, save = () => saveSettings({ theme })
  if (next === document.documentElement.dataset.theme) save(); else turn(save, from)
}
/** Goes dark or light along with the device, when set to match it. */
export const followDevice = () => device.addEventListener('change', () => { if (followsDevice()) turn(applyTheme) })
