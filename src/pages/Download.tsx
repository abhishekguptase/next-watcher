import { ArrowDownToLine, CalendarDays, Check, Compass, House, LibraryBig, Menu } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import app from '../app.json'
import { SCENE } from '../components/AuthArt'
import { Wordmark } from '../components/ui'
import type { MediaType } from '../lib/types'

const Art = ({ type }: { type: MediaType }) => <svg viewBox="0 0 200 300">{SCENE[type]}</svg>

/** The app's home screen, drawn in whatever colours the website is wearing. */
const Phone = () => (
  <div className="get-phone" aria-hidden="true"><div>
    <p><b>Good evening</b><small>One new episode is out today.</small></p>
    <div className="get-now"><Art type="movie" /><span><b>Tonight</b><small>S2 E5</small><i /><em><Check size={12} strokeWidth={3} /> Mark watched</em></span></div>
    <div className="get-tabs"><b>Your list</b><small>Coming up</small><small>For you</small></div>
    <div className="get-shelf">{(['anime', 'series', 'manga', 'tv'] as const).map(t => <Art key={t} type={t} />)}</div>
    <div className="get-week"><b>Your week</b><span>{[35, 60, 20, 80, 45, 100, 70].map((h, i) => <i key={i} style={{ height: `${h}%` }} />)}</span></div>
    <nav>{[House, LibraryBig, Compass, CalendarDays, Menu].map((Icon, i) => <span key={i} data-on={!i || undefined}><Icon size={16} /></span>)}</nav>
  </div></div>
)

const FILE = '/next-watcher.apk', FILL = 1800
const wait = (ms: number) => new Promise(done => setTimeout(done, ms))
/** Whether the file is really there. The site answers unknown addresses with a page, so that counts as missing. */
const ready = () => fetch(FILE, { method: 'HEAD', signal: AbortSignal.timeout(8000) }).then(r => r.ok && !r.headers.get('content-type')?.includes('html'), () => false)

/** The button fills up while the file is checked, then hands it to the browser, which shows the download itself. */
function Get() {
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'failed'>('idle'), [part, setPart] = useState(0), live = useRef(true), result = useRef<HTMLDivElement>(null)
  useEffect(() => { live.current = true; return () => { live.current = false } }, [])
  // The button is gone by now, so keyboard focus moves on to what replaced it.
  useEffect(() => { if (state === 'done') result.current?.focus({ preventScroll: true }) }, [state])
  const start = async () => {
    setState('busy'); setPart(0)
    const began = performance.now()
    const step = (now: number) => {
      const t = Math.min(1, Math.max(0, now - began) / FILL)
      if (!live.current) return
      setPart(Math.round((t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2) * 100))
      if (t < 1) requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
    const [there] = await Promise.all([ready(), wait(FILL + 200)])
    if (!live.current) return
    if (!there) return setState('failed')
    const link = document.createElement('a')
    link.href = FILE; link.download = 'next-watcher.apk'; link.click()
    setState('done')
  }
  return (
    <div className="get-go">
      <p className="muted">Version {app.version}, {app.size} MB. For Android 7 or newer</p>
      {state === 'done' ? <div className="get-done" role="status" tabIndex={-1} ref={result}><Check size={20} strokeWidth={2.75} /> Download started</div>
        : state === 'busy' ? <div className="get-bar" role="progressbar" aria-label="Starting download" aria-valuenow={part}>
          <span>Starting download <b>{part}%</b></span><span aria-hidden="true" style={{ clipPath: `inset(0 ${100 - part}% 0 0)` }}>Starting download <b>{part}%</b></span></div>
        : <button className="primary" onClick={() => void start()}><ArrowDownToLine size={20} /> {state === 'failed' ? 'Try again' : 'Download for Android'}</button>}
      <p className="get-help" role={state === 'failed' ? 'alert' : undefined}>{state === 'done' ? <>Didn't start? <a href={FILE} download>Download it directly</a></> : state === 'failed' ? "The download couldn't start. Check your connection." : ''}</p>
    </div>
  )
}

/** Only reached by its address: nothing in the app links here. */
export function Download() {
  return (
    <main className="get" tabIndex={-1}>
      <header><Link to="/" className="login-brand"><img src="/icon.svg" alt="" /> <Wordmark /></Link></header>
      <section>
        <div className="get-words">
          <h1>Your library, in your pocket</h1>
          <p>Mark episodes with a tap, see what comes out this week, and get a reminder when it does. Log in and everything you track here is there too.</p>
          <Get />
        </div>
        <div className="get-stage"><Phone /></div>
      </section>
    </main>
  )
}
