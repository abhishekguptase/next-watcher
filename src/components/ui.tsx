import { ArrowLeft, Check, CircleAlert, CircleCheck, Moon, Star, Sun, X } from 'lucide-react'
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { canAdvance, fraction, isReading, unitLabel } from '../lib/progress'
import { leftLabel, positionLabel, statusLabel, TYPE_LABEL } from '../lib/labels'
import { STATUSES, type Item, type MediaType, type Meta, type Status } from '../lib/types'
import { setProgress, setStatus } from '../lib/store'
import { saveSettings, useDark } from '../lib/settings'
import { learnTint, useTint } from '../lib/tint'

// ---- Page furniture ----

/** The app's name, dressed in the chosen font and palette. */
export const Wordmark = () => <span className="wordmark">Next <span>Watcher</span></span>

/** Every page opens with one of these: the title on the left, the page's actions on the right. */
export function PageHead({ title, back, children }: { title: string; back?: string; children?: ReactNode }) {
  return (
    <header className="page-head">
      {back && <Back to={back} />}
      <h1 title={title}>{title}</h1>
      {children && <div className="controls">{children}</div>}
    </header>
  )
}

/** Returns to the previous page, or to `to` when this page was opened directly. */
export function Back({ to }: { to: string }) {
  const nav = useNavigate()
  return <button className="icon back" aria-label="Back" title="Back" onClick={() => (history.state?.idx > 0 ? nav(-1) : nav(to))}><ArrowLeft size={20} /></button>
}

/** Switches between light and dark. `wide` spells it out, for menus. */
export function ThemeToggle({ wide }: { wide?: boolean }) {
  const dark = useDark(), Icon = dark ? Sun : Moon
  return <button className={wide ? 'theme-row' : 'icon theme'} role="switch" aria-checked={dark} aria-label="Dark mode" title={dark ? 'Switch to light' : 'Switch to dark'}
    onClick={() => saveSettings({ theme: dark ? 'light' : 'dark' })}>{wide ? <><Moon size={20} /> Dark mode <span className="knob" /></> : <Icon size={20} />}</button>
}

/** Fades in only if reading the library takes long enough to notice. */
export const Loading = () => <p className="late muted" role="status">Loading</p>

// ---- Posters and the colours they bring ----

/** Sharper artwork, for the few places a poster is shown large. */
const large = (url: string) => url.replace('/t/p/w342/', '/t/p/w780/').replace('/medium_portrait/', '/original_untouched/')

export function Poster({ meta, item, big }: { meta: Meta; item?: Item; big?: boolean }) {
  // Hosts that refuse to share pixels get a second, plain request; only the colour is lost.
  const [tries, setTries] = useState<{ url?: string; n: number }>({ n: 0 })
  const n = tries.url === meta.poster ? tries.n : 0
  const [sharp, setSharp] = useState<string>()
  const url = meta.poster
  useEffect(() => {
    if (!big || !url || large(url) === url || !matchMedia('(min-width: 761px)').matches) return
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => setSharp(url)
    img.src = large(url)
    return () => { img.onload = null }
  }, [big, url])
  const done = item?.status === 'completed'
  const part = item && !done && item.progress > 0 ? fraction(item) : undefined
  return (
    <div className="poster" data-type={meta.mediaType}>
      <span className="poster-blank" aria-hidden="true">{meta.title}</span>
      {url && n < 2 && <img key={`${url} ${n}`} src={big && sharp === url ? large(url) : url} alt="" crossOrigin={n ? undefined : 'anonymous'}
        loading={big ? 'eager' : 'lazy'} decoding="async"
        onLoad={e => { if (!n) learnTint(url, e.currentTarget) }} onError={() => setTries({ url, n: n + 1 })} />}
      {done && <span className="done"><Check size={16} strokeWidth={3} /></span>}
      {part !== undefined && <Meter part={part} />}
    </div>
  )
}

export const Meter = ({ part }: { part: number }) => <span className="meter"><i style={{ width: part > 0 ? `${Math.max(4, part * 100)}%` : 0 }} /></span>

/** A block painted in the title's own colour. */
export function Flood({ meta, className = '', children }: { meta: Meta; className?: string; children: ReactNode }) {
  const tint = useTint(meta)
  return <div className={`flood ${className}`} data-tint style={tint}>{children}</div>
}
export const href = (i: Pick<Item, 'id'>) => `/title/${encodeURIComponent(i.id)}`

/** What marking this title once would do. */
export function nextUp(item: Item) {
  const movie = item.mediaType === 'movie'
  const next = unitLabel(item, item.progress + 1), verb = isReading(item.mediaType) ? 'read' : 'watched'
  return {
    next: movie ? 'Movie' : next, verb, more: canAdvance(item) && item.status !== 'completed', left: movie ? '' : leftLabel(item),
    part: item.total && !movie ? fraction(item) : undefined,
    mark: () => void (movie ? changeStatusWithToast(item, 'completed') : advance(item)),
    label: movie ? `Mark ${item.title} watched` : `Mark ${item.title} ${next} ${verb}`,
  }
}

/** The one-tap tick. It keeps its place when there is nothing left to mark. */
export function Mark({ item }: { item: Item }) {
  const n = nextUp(item)
  return n.more ? <button className="icon mark" aria-label={n.label} title={n.label} onClick={n.mark}><Check size={20} strokeWidth={2.75} /></button>
    : <span className="icon mark" data-done title="Nothing left to mark"><Check size={18} /></span>
}
const inPlay = (i: Item) => i.status === 'active' || i.status === 'again'

export function Rating({ item }: { item: Item }) {
  return item.rating ? <span className="stars" aria-label={`rated ${item.rating} out of 10`}><Star size={13} />{item.rating}</span> : null
}

/** `next` shows what comes next and how much is left, for titles you are in the middle of. */
export function TitleCard({ item, next }: { item: Item; next?: boolean }) {
  const n = nextUp(item)
  return (
    <div className="addable">
      <Link to={href(item)} className="card" title={item.title}>
        <Poster meta={item} item={item} />
        <strong>{item.title}</strong>
        <span className="card-meta muted"><span>{next ? n.more ? `Next: ${n.next}` : 'Caught up' : positionLabel(item)}</span><Rating item={item} /></span>
      </Link>
      {inPlay(item) && n.more && <Mark item={item} />}
    </div>
  )
}

/** Splits a long page into tabs on phones, so there is little to scroll. Wide screens show everything and no tabs.
    Mark each section with `data-part={n}` inside an element with `data-at={at}`. A name left out drops its tab. */
export function useParts() {
  const [pick, setPick] = useState<number>()
  return (label: string, names: (string | false)[], link?: (at: number) => ReactNode) => {
    const at = pick !== undefined && names[pick] ? pick : Math.max(0, names.findIndex(Boolean))
    const options = names.flatMap((n, i) => n ? [{ value: String(i), label: n }] : [])
    return { at, bar: options.length > 1 && <div className="parts"><Chips look="tabs" label={label} value={String(at)} onChange={v => setPick(Number(v))} options={options} />{link?.(at)}</div> }
  }
}

export function StatusSelect({ value, type, onChange, label = 'Status' }: {
  value: Status; type: MediaType; onChange: (s: Status) => void; label?: string
}) {
  return (
    <select aria-label={label} value={value} onChange={e => onChange(e.target.value as Status)}>
      {STATUSES.map(s => <option key={s} value={s}>{statusLabel(s, type)}</option>)}
    </select>
  )
}

export const metaLine = (m: Meta) => [TYPE_LABEL[m.mediaType], m.year].filter(Boolean).join(', ')

/** A row of mutually exclusive choices. It wraps on wide screens and scrolls sideways on phones. */
export function Chips({ label, value, options, onChange, look = '' }: {
  label: string; value: string; options: { value: string; label: string; count?: number }[]; onChange: (v: string) => void
  /** `tabs` underlines the current one instead of filling it. */
  look?: 'tabs' | ''
}) {
  const row = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const r = row.current, on = r?.querySelector<HTMLElement>('[aria-pressed=true]')
    if (r && on) r.scrollTo({ left: on.offsetLeft - r.offsetLeft - 24 })
  }, [value])
  return (
    <div className={`chips ${look}`} role="group" aria-label={label} ref={row}>
      {options.map(o => <button key={o.value} aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
        {o.label}{o.count != null && <span className="n">{o.count}</span>}</button>)}
    </div>
  )
}

export const SkeletonGrid = () => (
  <div className="grid" role="status" aria-label="Loading">
    {Array.from({ length: 12 }, (_, i) => <div key={i} className="card skeleton"><div className="poster" /><i /><i /></div>)}
  </div>
)

// ---- Toasts ----

interface Toast { id: number; text: string; undo?: () => void; failed?: boolean }
let toastNow: Toast | null = null
let toastId = 0
let toastTimer: ReturnType<typeof setTimeout>
const toastSubs = new Set<() => void>()
const show = (t: Toast | null) => { toastNow = t; toastSubs.forEach(f => f()) }
export function toast(text: string, undo?: () => void, failed = false) {
  clearTimeout(toastTimer)
  show({ id: ++toastId, text, undo, failed })
  toastTimer = setTimeout(() => show(null), undo || failed ? 7000 : 4000)
}
export const toastError = (e: unknown) => toast(e instanceof Error ? e.message : 'Something went wrong. Try again.', undefined, true)
export function Toasts() {
  const t = useSyncExternalStore(f => { toastSubs.add(f); return () => { toastSubs.delete(f) } }, () => toastNow)
  return (
    <div className="toasts" role="status">
      {t && <div className="toast" key={t.id}>
        {t.failed ? <CircleAlert size={20} /> : <CircleCheck size={20} />}
        <span>{t.text}</span>
        {t.undo && <button className="link" onClick={() => { t.undo!(); show(null) }}>Undo</button>}
        <button className="icon" aria-label="Dismiss" onClick={() => show(null)}><X size={18} /></button>
      </div>}
    </div>
  )
}

/** Moves one episode/chapter on, with a way back. */
export async function advance(item: Item) {
  const n = item.progress + 1
  await setProgress(item.id, n)
  const verb = item.mediaType === 'manga' || item.mediaType === 'manhwa' ? 'read' : 'watched'
  toast(`${item.title}: ${unitLabel(item, n)} ${verb}`, () => void setProgress(item.id, item.progress))
}

export async function changeStatusWithToast(item: Item, s: Status) {
  await setStatus(item.id, s)
  toast(`${item.title}: ${statusLabel(s, item.mediaType)}`)
}

// ---- Dialog ----

export function Dialog({ title, tint, className = '', onClose, children }: { title: string; tint?: CSSProperties; className?: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
    // Not on touch screens, where focusing a field would raise the keyboard over the dialog.
    if (matchMedia('(pointer: fine)').matches) ref.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus()
  }, [])
  return (
    <dialog ref={ref} className={`${tint ? 'flood' : ''} ${className}`} data-tint={tint && ''} style={tint} aria-label={title} onClose={onClose}
      onClick={e => { if (e.target === ref.current) ref.current?.close() }}>
      <div className="dialog-body">
        <header><h2>{title}</h2>
          <button className="icon" aria-label="Close" onClick={() => ref.current?.close()}><X size={20} /></button>
        </header>
        {children}
      </div>
    </dialog>
  )
}

/** Asks before something that can't be undone. */
export function Confirm({ title, action, danger = true, onConfirm, onClose, children }: {
  title: string; action: string; danger?: boolean; onConfirm: () => Promise<unknown>; onClose: () => void; children: ReactNode
}) {
  const [busy, setBusy] = useState(false)
  const go = async () => {
    setBusy(true)
    try { await onConfirm() } catch (e) { toastError(e); setBusy(false) }
  }
  return (
    <Dialog title={title} onClose={onClose}>
      <p>{children}</p>
      <footer>
        <button data-autofocus onClick={onClose}>Cancel</button>
        <button className={danger ? 'primary destructive' : 'primary'} disabled={busy} onClick={() => void go()}>{action}</button>
      </footer>
    </Dialog>
  )
}

export function Empty({ title, children }: { title: string; children: ReactNode }) {
  return <div className="empty"><h2>{title}</h2><div>{children}</div></div>
}

export function Notice({ failed, children }: { failed?: boolean; children: ReactNode }) {
  return <div className="notice" data-failed={failed || undefined} role={failed ? 'alert' : 'status'}>
    {failed && <CircleAlert size={20} />}<div>{children}</div></div>
}

export function Notices({ errors, onRetry }: { errors: string[]; onRetry?: () => void }) {
  return errors.length ? <Notice failed>{errors.map(e => <p key={e}>{e}</p>)}
    {onRetry && <button className="link" onClick={onRetry}>Try again</button>}</Notice> : null
}
