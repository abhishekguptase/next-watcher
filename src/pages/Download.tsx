import { ArrowDownToLine, CalendarDays, Check, Compass, House, LibraryBig, Menu } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { SCENE } from '../components/AuthArt'
import { Wordmark } from '../components/ui'
import type { MediaType } from '../lib/types'

const REPO = 'abhishekguptase/next-watcher', FILE = 'next-watcher.apk'

interface Release { url: string; about?: string }
/** The newest app published on GitHub. Null when there is none yet; undefined while asking. */
function useRelease() {
  const [release, setRelease] = useState<Release | null>()
  useEffect(() => {
    // When GitHub can't be asked, its own address for the newest file still works.
    const plain = { url: `https://github.com/${REPO}/releases/latest/download/${FILE}` }
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 6000)
    let live = true
    fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { signal: ctl.signal }).then(async r => {
      if (r.status === 404) return null
      if (!r.ok) return plain
      const { tag_name, assets } = await r.json() as { tag_name: string; assets: { name: string; size: number; browser_download_url: string }[] }
      const file = assets.find(a => a.name === FILE) ?? assets.find(a => a.name.endsWith('.apk'))
      return file ? { url: file.browser_download_url, about: `Version ${tag_name.replace(/^\D+/, '')}, ${Math.round(file.size / 1048576)} MB` } : null
    }).catch(() => plain).then(r => { if (live) setRelease(r) }).finally(() => clearTimeout(timer))
    return () => { live = false; clearTimeout(timer); ctl.abort() }
  }, [])
  return release
}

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

/** Only reached by its address: nothing in the app links here. */
export function Download() {
  const release = useRelease()
  return (
    <main className="get" tabIndex={-1}>
      <header><Link to="/" className="login-brand"><img src="/icon.svg" alt="" /> <Wordmark /></Link></header>
      <section className="get-top">
        <div className="get-words">
          <h1>Your library, in your pocket</h1>
          <p>Mark episodes with a tap, see what comes out this week, and get a reminder when it does. Log in and everything you track here is there too.</p>
          <div className="get-go">
            {release === null ? <button className="primary" disabled>Not released yet</button>
              : <a className="button primary" href={release?.url} aria-disabled={!release || undefined}><ArrowDownToLine size={20} /> Download for Android</a>}
            <span className="muted" role="status">{release === null ? 'The first version is on its way. Check back soon.' : `${release?.about ? `${release.about}. ` : ''}For Android 7 or newer`}</span></div>
        </div>
        <Phone />
      </section>
      <section className="get-how" aria-label="How to install">
        <ol>
          <li><h2>Download the file</h2><p>Open <b>{location.host}<wbr />/download</b> on your phone and press the button.</p></li>
          <li><h2>Allow the install</h2><p>Open the file. Android asks once if your browser may install apps, because this one isn't from the Play Store.</p></li>
          <li><h2>Log in</h2><p>Use the account you have here. No account? Your library can live on the phone alone.</p></li>
        </ol>
        <p className="muted">On an iPhone, open <Link to="/">the website</Link> in Safari, press Share, then Add to Home Screen.</p>
      </section>
    </main>
  )
}
