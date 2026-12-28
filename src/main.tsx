import '@fontsource-variable/inter'
import '@fontsource-variable/nunito'
import '@fontsource-variable/lora'
import '@fontsource-variable/space-grotesk'
import '@fontsource-variable/literata'
import '@fontsource-variable/jetbrains-mono'
import './styles.css'
import './looks.css'
import './phone.css'
import { App as NativeApp } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { CalendarDays, ChartNoAxesCombined, ChevronsUpDown, CircleUserRound, Compass, GalleryVerticalEnd, Heart, History as Past, House, LibraryBig, LogOut, Menu, Search, Settings as Cog, UserRound } from 'lucide-react'
import { StrictMode, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useNavigate, useNavigationType } from 'react-router'
import { Avatar, LEAVE } from './components/personal'
import { Confirm, Dialog, Empty, Loading, Notice, PageHead, ThemeToggle, toast, Toasts, Wordmark } from './components/ui'
import { FIND, Finder } from './components/Finder'
import { logOut, startCloud, supabase, syncNow, useCloud } from './lib/cloud'
import { useItems } from './lib/hooks'
import { useProfile } from './lib/profile'
import { refreshReleases } from './lib/releases'
import { applyTheme } from './lib/settings'
import { clearDevice, unsyncedCount } from './lib/sync'
import { Appearance } from './pages/Appearance'
import { Calendar } from './pages/Calendar'
import { CollectionPage, Collections } from './pages/Collections'
import { Dashboard } from './pages/Dashboard'
import { Discover } from './pages/Discover'
import { Download } from './pages/Download'
import { Favourites } from './pages/Favourites'
import { History } from './pages/History'
import { Home } from './pages/Home'
import { Library } from './pages/Library'
import { forgetGuest, isGuest, Login } from './pages/Login'
import { Profile } from './pages/Profile'
import { Settings } from './pages/Settings'
import { Title } from './pages/Title'

/** Down the side on wide screens. Phones show the ones with a true at the end, and keep the rest behind More. */
const MAIN = [['/home', 'Home', House, true], ['/library', 'Library', LibraryBig, true], ['/discover', 'For you', Compass, true], ['/calendar', 'Calendar', CalendarDays, true],
  ['/collections', 'Collections', GalleryVerticalEnd, false], ['/favourites', 'Favourites', Heart, false], ['/dashboard', 'Dashboard', ChartNoAxesCombined, false]] as const
/** Under a line in the sidebar. */
const MINE = [['/history', 'History', Past, false], ['/settings', 'Settings', Cog, false]] as const
const EXTRA = [...MAIN.filter(l => !l[3]), ...MINE]

/** New pages open at the top; going back returns to where you were. */
function useScrollMemory() {
  const { key, pathname } = useLocation()
  const how = useNavigationType()
  const saved = useRef(new Map<string, number>())
  const last = useRef<string>(undefined)
  // A layout effect, so the old page stops recording before its removal resets the scroll to 0.
  useLayoutEffect(() => {
    history.scrollRestoration = 'manual'
    const samePage = last.current === pathname
    last.current = pathname
    const target = how === 'POP' ? saved.current.get(key) ?? 0 : 0
    const remember = () => { saved.current.set(key, scrollY) }
    const listen = () => {
      remember()
      addEventListener('scroll', remember, { passive: true })
      // Scroll events arrive late; a click that leaves the page must record where it happened.
      addEventListener('click', remember, true)
    }
    const deadline = performance.now() + 2000
    let frame = 0
    // The library loads a moment after the page does, so wait until there is enough to scroll.
    const restore = () => {
      if (document.documentElement.scrollHeight < target + innerHeight && performance.now() < deadline) {
        frame = requestAnimationFrame(restore)
        return
      }
      scrollTo(0, target)
      listen()
    }
    if (samePage) listen(); else restore()
    return () => {
      cancelAnimationFrame(frame)
      removeEventListener('scroll', remember)
      removeEventListener('click', remember, true)
    }
  }, [key])
}

function Shell() {
  const { pathname, hash } = useLocation()
  useScrollMemory()
  const [more, setMore] = useState(false)
  const [finding, setFinding] = useState(false)
  /** How many changes would be lost by logging out now; undefined when nobody asked. */
  const [leaving, setLeaving] = useState<number>()
  const cloud = useCloud(), me = useProfile(), items = useItems(), nav = useNavigate()
  useEffect(() => {
    const ask = async () => { setMore(false); await syncNow(); setLeaving(await unsyncedCount()) }
    addEventListener(LEAVE, ask)
    return () => removeEventListener(LEAVE, ask)
  }, [])
  const name = me?.name.split(' ')[0]
  const main = useRef<HTMLElement>(null), menu = useRef<HTMLDivElement>(null)
  // "/" or Ctrl+K opens quick find from any page, unless you are typing or a dialog is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest?.('input, textarea, select')
      const combo = e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey)
      if ((!combo && (e.key !== '/' || typing || e.ctrlKey || e.altKey || e.metaKey)) || document.querySelector('dialog[open]')) return
      e.preventDefault()
      setFinding(true)
    }
    const open = () => setFinding(true)
    addEventListener('keydown', onKey)
    addEventListener(FIND, open)
    return () => { removeEventListener('keydown', onKey); removeEventListener(FIND, open) }
  }, [])
  useEffect(() => {
    setMore(false)
    setFinding(false)
    // Keyboard and screen reader users continue from the new page, unless it focused something itself.
    if (document.activeElement !== document.body && !main.current?.contains(document.activeElement)) main.current?.focus({ preventScroll: true })
  }, [pathname])
  const own = name ? `${name}'s library` : ''
  useEffect(() => {
    const page = pathname === '/profile' ? 'Profile' : pathname.startsWith('/download') ? 'Download' : [...MAIN, ...MINE].find(([to]) => to !== '/home' && pathname.startsWith(to))?.[1]
    document.title = page ? `${page} | Next Watcher` : 'Next Watcher'
  }, [pathname])
  // The website's front page is a page of its own (index.html). In the Android wrapper, or offline, the app may still be opened there.
  if (pathname === '/') return <Navigate to={`/home${location.search}${location.hash}`} replace />
  // Addresses used to look like /#/library. Links saved back then still open the right page.
  if (hash.startsWith('#/')) return <Navigate to={hash.replace(/^#\/+/, '/')} replace />
  // Open to anyone, and only found by its address.
  if (/^\/download\/?$/.test(pathname)) return <Download />
  if (pathname === '/login') return <><Login /><Toasts /></>
  if (cloud.recovering) return <Navigate to="/login" replace />
  // A new device starts at the login page. One that already holds a library never gets locked out of it.
  if (!items?.length && !isGuest() && !cloud.session) return items && cloud.ready ? <Navigate to="/login" replace /> : <Loading />
  // A title belongs to the library, so its page keeps Library lit.
  const here = (to: string) => pathname.startsWith(to) || (to === '/library' && pathname.startsWith('/title/'))
  const link = ([to, label, Icon]: (typeof MAIN | typeof MINE)[number], extra = '') =>
    <Link key={to} to={to} className={extra} aria-current={here(to) ? 'page' : undefined}><Icon size={20} /> <span>{label}</span></Link>
  // The profile belongs to an account, so without one this leads to the login page and then back to the profile.
  const guest = !!supabase && !cloud.session
  const face = <><Avatar profile={me} /><span><strong>{me?.name || me?.username || 'Add your name'}</strong>
        <small>{cloud.session && (cloud.error || cloud.noProfiles) ? 'Not fully saved' : me?.username ? `@${me.username}` : cloud.session ? 'Logged in' : 'This device only'}</small></span></>
  const who = guest ? <Link to="/login" state={{ from: '/profile' }} className="me-who" title="Log in or sign up to view your profile"><span className="avatar" aria-hidden="true"><CircleUserRound size={24} /></span>
    <span><strong>Log in / Sign up</strong><small>To view your profile</small></span></Link> : <Link to="/profile" className="me-who" aria-current={pathname === '/profile' ? 'page' : undefined} aria-label={`Profile: ${me?.name || me?.username || 'add your name'}`}>{face}</Link>
  // At the foot of the sidebar, someone logged in gets a small menu. The browser closes it on Escape or a click elsewhere.
  const shut = () => menu.current?.hidePopover()
  const foot = cloud.session ? <>
    <button className="me-who" popoverTarget="me-menu" data-here={pathname === '/profile' || undefined} aria-label={`Account: ${me?.name || me?.username || 'you'}`}>{face}<ChevronsUpDown size={16} aria-hidden="true" /></button>
    <div id="me-menu" className="me-menu" popover="auto" ref={menu}>
      <Link to="/profile" onClick={shut} aria-current={pathname === '/profile' ? 'page' : undefined}><UserRound size={18} /> Profile</Link>
      <button onClick={() => { shut(); dispatchEvent(new Event(LEAVE)) }}><LogOut size={18} /> Log out</button></div></> : who
  return (
    <div className="shell">
      <button className="skip" onClick={() => main.current?.focus()}>Skip to content</button>
      <nav aria-label="Main">
        <Link to="/home" className="brand" title="Next Watcher"><img src="/icon.svg" alt="" /> <span><Wordmark />{own && <small>{own}</small>}</span></Link>
        <div className="links">{MAIN.map(l => link(l, l[3] ? '' : 'desktop'))}<hr />{MINE.map(l => link(l, 'desktop'))}</div>
        <section className="foot" aria-label="Your account">{foot}</section>
        <div className="tools"><button className="find" aria-label="Find or add a title" onClick={() => setFinding(true)}><Search size={20} /> <span>Find or add</span> <kbd aria-hidden="true">/</kbd></button>
          <ThemeToggle /></div>
        <button className="mobile" aria-current={EXTRA.some(([to]) => here(to)) ? 'page' : undefined} onClick={() => setMore(true)}>
          <Menu size={20} /> <span>More</span></button>
      </nav>
      <main ref={main} tabIndex={-1}><div className="page">
        {cloud.otherAccount && <Notice failed><p>This device holds a library from another account. To use this account here, clear it first. Anything the other account hadn't saved to the cloud will be lost.</p>
          <button className="danger" onClick={async () => { await clearDevice(); void syncNow() }}>Clear this device and continue</button></Notice>}
        <Routes>
          <Route path="/home" element={<Home />} />
          <Route path="/library" element={<Library />} />
          <Route path="/discover" element={<Discover />} />
          <Route path="/calendar" element={<Calendar />} />
          <Route path="/collections" element={<Collections />} />
          <Route path="/collections/:id" element={<CollectionPage />} />
          <Route path="/favourites" element={<Favourites />} />
          <Route path="/history" element={<History />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/stats" element={<Navigate to="/dashboard" replace />} />
          <Route path="/profile" element={!guest ? <Profile /> : cloud.ready ? <Navigate to="/login" state={{ from: '/profile' }} replace /> : <Loading />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/settings/appearance" element={<Appearance />} />
          <Route path="/title/:id" element={<Title />} />
          <Route path="*" element={<><PageHead title="Page not found" /><Empty title="There's nothing at this address"><Link className="button primary" to="/home">Go home</Link></Empty></>} />
        </Routes>
      </div></main>
      {more && <Dialog title="More" onClose={() => setMore(false)}><div className="sheet-links">{EXTRA.map(l => link(l))}<ThemeToggle wide /></div></Dialog>}
      {finding && <Finder onClose={() => setFinding(false)} />}
      {leaving !== undefined && <Confirm title="Log out?" action="Log out" danger={!!leaving} onClose={() => setLeaving(undefined)}
        onConfirm={async () => { await logOut(); forgetGuest(); setLeaving(undefined); nav('/login', { replace: true }); toast('Logged out') }}>
        {leaving ? `${leaving} ${leaving === 1 ? "change hasn't" : "changes haven't"} been saved to the cloud and will be lost. Reconnect first to keep them.`
          : 'Your library and profile are safe in the cloud. They will be removed from this device until you log in again.'}</Confirm>}
      <Toasts />
    </div>
  )
}

applyTheme()
// Posters are now stored in a form whose colours can be read; drop the old copies.
if ('caches' in window) void caches.delete('posters')
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme)
startCloud()
void refreshReleases()
// Ask the browser not to evict the library when storage runs low.
void navigator.storage?.persist?.()
if (Capacitor.isNativePlatform()) {
  void NativeApp.addListener('backButton', ({ canGoBack }) => {
    const dialog = document.querySelector<HTMLDialogElement>('dialog[open]')
    if (dialog) dialog.close()
    else if (canGoBack) history.back()
    else void NativeApp.exitApp()
  })
}
createRoot(document.getElementById('root')!).render(<StrictMode><BrowserRouter><Shell /></BrowserRouter></StrictMode>)
