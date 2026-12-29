import { RotateCcw } from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'
import { Chips, PageHead, toast, useParts } from '../components/ui'
import { FONTS, LOOKS, PALETTES, PLAIN } from '../lib/looks'
import { saveSettings, useDark, useSettings, type Theme } from '../lib/settings'
import { changeTheme } from '../lib/turn'

export const ThemeChips = () => <Chips label="Theme" value={useSettings().theme} onChange={v => changeTheme(v as Theme, document.activeElement?.closest('button'))}
  options={[{ value: 'system', label: 'Match device' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />

/** One choice in a group: real radio buttons, so the arrow keys work. */
const Tile = ({ group, on, label, about, onPick, children }: { group: string; on: boolean; label: string; about?: string; onPick: () => void; children: ReactNode }) => (
  <label className="tile"><input type="radio" name={group} checked={on} onChange={onPick} />{children}
    <span className="tile-name"><strong>{label}</strong>{about && <small>{about}</small>}</span></label>
)
const Choice = ({ title, about, className, part, children }: { title: string; part: number; about: string; className: string; children: ReactNode }) => (
  <section className="panel" aria-label={title} data-part={part}><div><h2>{title}</h2><p className="muted small">{about}</p></div><div className={`tiles ${className}`} role="radiogroup" aria-label={title}>{children}</div></section>
)

export function Appearance() {
  const s = useSettings(), theme = useDark() ? 'dark' : 'light'
  const hue = (palette: string) => palette === 'own' ? { '--a': s.hue } as CSSProperties : undefined
  const now = { look: s.look, palette: s.palette, hue: s.hue, font: s.font }
  const plain = s.look === PLAIN.look && s.palette === PLAIN.palette && s.font === PLAIN.font
  const { at, bar } = useParts()('Appearance', ['Style', 'Colours', 'Font'])
  return (
    <div className="whole" data-at={at}>
      <PageHead title="Appearance" back="/settings">
        <button disabled={plain} onClick={() => { saveSettings(PLAIN); toast('Back to the original look', () => saveSettings(now)) }}><RotateCcw size={18} /> Reset</button></PageHead>
      {bar}
      <Choice part={0} title="Style" about="How cards, buttons and backgrounds are drawn." className="looks">
        {LOOKS.map(([id, label, about]) => <Tile key={id} group="look" on={s.look === id} label={label} about={about} onPick={() => saveSettings({ look: id })}>
          <span className="sample" aria-hidden="true" data-look={id} data-palette={s.palette} data-theme={theme} style={hue(s.palette)}><span><i /><i /><b /></span></span></Tile>)}</Choice>
      <Choice part={1} title="Colours" about="Every palette has a light and a dark version." className="palettes">
        {PALETTES.map(([id, label]) => <Tile key={id} group="palette" on={s.palette === id} label={label} onPick={() => saveSettings({ palette: id })}>
          <span className="swatch" aria-hidden="true" data-palette={id} data-theme={theme} style={hue(id)}><i /><i /><i /><i /></span></Tile>)}
        {s.palette === 'own' && <label className="hue">Your colour<input type="range" min={0} max={360} step={1} value={s.hue} onChange={e => saveSettings({ hue: Number(e.target.value) })} /></label>}</Choice>
      <Choice part={2} title="Font" about="Used for headings and text." className="fonts">
        {FONTS.map(([id, label, about]) => <Tile key={id} group="font" on={s.font === id} label={label} about={about} onPick={() => saveSettings({ font: id })}>
          <span className="letters" aria-hidden="true" data-font={id}>Aa</span></Tile>)}</Choice>
      <section className="panel" data-part={1}><div><h2>Light or dark</h2><p className="muted small">Match device follows your light or dark setting.</p></div><ThemeChips /></section>
      <p className="muted small">These choices are kept on this device.</p>
    </div>
  )
}
