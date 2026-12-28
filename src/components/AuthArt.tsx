import { useEffect, useState, type ReactNode } from 'react'
import { TYPE_PLURAL } from '../lib/labels'
import { MEDIA_TYPES, type MediaType } from '../lib/types'

/** A made-up poster for each kind of title, drawn in the app's own blues and beiges. 200 by 300. */
export const SCENE: Record<MediaType, ReactNode> = {
  movie: <><rect width="200" height="300" fill="#14264f" /><circle cx="112" cy="138" r="54" fill="#ecd9b4" />
    <path d="M0 214q52-58 104-20t96-26v132H0z" fill="#3f6fe0" /><path d="M0 256q64-46 122-14t78-12v70H0z" fill="#bcd0f7" /></>,
  series: <><rect width="200" height="300" fill="#ecd9b4" />{[150, 118, 86, 54].map((r, i) => <circle key={r} cx="30" cy="272" r={r} fill={['#f6ebd3', '#8fb0f5', '#2f62d9', '#14264f'][i]} />)}</>,
  tv: <><rect width="200" height="300" fill="#d9e5fb" /><rect x="22" y="96" width="156" height="112" rx="20" fill="#14264f" />
    <path d="M22 168h156v20a20 20 0 0 1-20 20H42a20 20 0 0 1-20-20z" fill="#2f62d9" /><circle cx="76" cy="146" r="22" fill="#ecd9b4" /><path d="M64 236h72" stroke="#14264f" strokeWidth="10" strokeLinecap="round" /></>,
  anime: <><rect width="200" height="300" fill="#f6ebd3" /><circle cx="100" cy="164" r="66" fill="#2f62d9" />
    {[0, 1, 2, 3].map(i => <path key={i} d={`M-20 ${190 + i * 30}q30-26 60 0t60 0 60 0 60 0v140H-20z`} fill={['#8fb0f5', '#d9e5fb', '#ecd9b4', '#14264f'][i]} />)}</>,
  manga: <><rect width="200" height="300" fill="#8fb0f5" /><g fill="#fff"><path d="M16 62h104l-22 96H16z" /><path d="M134 62h50v96h-72z" /><path d="M16 172h168v50L16 244z" /><path d="M16 258l168-22v48H16z" /></g>
    <circle cx="58" cy="112" r="24" fill="#14264f" /><path d="M118 158l32-96 6 0-20 96zM150 158l22-96h6l-16 96z" fill="#2f62d9" /><path d="M16 222l168-34v34L16 244z" fill="#ecd9b4" /></>,
  manhwa: <><rect width="200" height="300" fill="#2f62d9" /><rect x="58" y="58" width="126" height="80" rx="12" fill="#f6ebd3" /><rect x="58" y="150" width="126" height="92" rx="12" fill="#14264f" /><rect x="58" y="254" width="126" height="80" rx="12" fill="#bcd0f7" />
    <circle cx="146" cy="98" r="20" fill="#8fb0f5" /><path d="M58 222q36-46 70-16t56-14v38a12 12 0 0 1-12 12H70a12 12 0 0 1-12-12z" fill="#ecd9b4" /></>,
}
const PALE = new Set<MediaType>(['movie', 'manhwa'])

const ONE: Record<MediaType, string> = { movie: 'movie', series: 'web series', tv: 'TV show', anime: 'anime', manga: 'manga', manhwa: 'manhwa' }

/** The backdrop of the log in and sign up page. It takes each kind of title in turn: its card rises, its name joins the line, and the blue shifts. */
export function AuthArt() {
  const [on, setOn] = useState(0)
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = setInterval(() => { if (!document.hidden) setOn(i => (i + 1) % MEDIA_TYPES.length) }, 3200)
    return () => clearInterval(timer)
  }, [])
  const type = MEDIA_TYPES[on]
  return (
    <aside className="login-art" data-on={type} aria-label="About Next Watcher">
      <div className="fan type-fan" aria-hidden="true">{MEDIA_TYPES.map(t => (
        <span key={t} className="fan-card" data-up={t === type || undefined}><svg viewBox="0 0 200 300">{SCENE[t]}<text x="16" y="38" fill={PALE.has(t) ? '#fff' : '#14264f'}>{TYPE_PLURAL[t]}</text></svg></span>))}</div>
      <div><p aria-hidden="true">Every <span className="turn-word" key={type}>{ONE[type]}</span><br />on one shelf.</p>
        <span>Keep your place in everything you watch and read.</span></div>
    </aside>
  )
}
