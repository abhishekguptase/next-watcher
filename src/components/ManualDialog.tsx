import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { isReading } from '../lib/progress'
import { TYPE_LABEL } from '../lib/labels'
import { addItem } from '../lib/store'
import { MEDIA_TYPES, type MediaType } from '../lib/types'
import { Dialog, toast } from './ui'

export function ManualDialog({ title: initial, onClose }: { title: string; onClose: () => void }) {
  const [type, setType] = useState<MediaType>('movie')
  const [error, setError] = useState<{ field: string; text: string }>()
  const nav = useNavigate()
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget, f = new FormData(form)
    const text = (k: string) => String(f.get(k) ?? '').trim()
    const fail = (field: string, message: string) => {
      setError({ field, text: message })
      form.querySelector<HTMLElement>(`[name=${field}]`)?.focus()
    }
    const list = (k: string) => text(k).split(',').map(s => s.trim()).filter(Boolean)
    if (!text('title')) return fail('title', 'Enter a title.')
    const counts = list('count').map(Number)
    if (counts.some(n => !Number.isInteger(n) || n < 1)) return fail('count', 'Use whole numbers separated by commas, such as 10, 8, 8.')
    const poster = text('poster')
    if (poster && !/^https?:\/\//i.test(poster)) return fail('poster', 'Start the link with https://')
    const total = type === 'movie' ? 1 : counts.length ? counts.reduce((a, b) => a + b, 0) : undefined
    const id = await addItem({
      source: 'manual', sourceId: crypto.randomUUID(), mediaType: type, title: text('title'),
      year: Number(text('year')) || undefined, genres: list('genres'), poster: poster || undefined,
      description: text('description') || undefined, total,
      seasons: counts.length > 1 && !isReading(type) ? counts : undefined,
      unitMinutes: Number(text('minutes')) || undefined,
      releaseDate: text('release') || undefined, finished: total != null,
    }, 'want')
    toast(`${text('title')} added to your library`)
    onClose()
    nav(`/title/${encodeURIComponent(id)}`)
  }
  // Points a field at its error message, so it is announced along with the field.
  const check = (field: string) => error?.field === field ? { 'aria-invalid': true, 'aria-describedby': 'field-error' } : {}
  const problem = (field: string) => error?.field === field && <span className="field-error" id="field-error" role="alert">{error.text}</span>
  return (
    <Dialog title="Add a title by hand" onClose={onClose}>
      <form className="fields" onSubmit={submit} onInput={() => setError(undefined)} noValidate>
        <div><label>Title<input name="title" placeholder="Paddington in Peru" required maxLength={300} defaultValue={initial} data-autofocus {...check('title')} /></label>{problem('title')}</div>
        <label>Type<select value={type} onChange={e => setType(e.target.value as MediaType)}>
          {MEDIA_TYPES.map(t => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}</select></label>
        {type !== 'movie' && <div><label>{isReading(type) ? 'Chapters, if finished' : 'Episodes in each season, if known'}
          <input name="count" placeholder={isReading(type) ? '120' : '10, 8, 8'} {...check('count')} /></label>{problem('count')}</div>}
        {type === 'movie' && <label>Release date<input name="release" type="date" /></label>}
        <label>Year<input name="year" type="number" placeholder="2024" min={1870} max={2100} /></label>
        <label>Minutes per {type === 'movie' ? 'movie' : isReading(type) ? 'chapter' : 'episode'}
          <input name="minutes" type="number" placeholder={isReading(type) ? '8' : type === 'movie' ? '110' : '45'} min={1} max={2000} /></label>
        <label>Genres<input name="genres" placeholder="Drama, Mystery" /></label>
        <div><label>Poster link<input name="poster" type="url" placeholder="https://example.com/poster.jpg" {...check('poster')} /></label>{problem('poster')}</div>
        <label className="wide">Description<textarea name="description" rows={3} placeholder="What it's about, in a sentence or two" /></label>
        <footer className="wide"><button type="button" onClick={onClose}>Cancel</button><button className="primary">Add to library</button></footer>
      </form>
    </Dialog>
  )
}
