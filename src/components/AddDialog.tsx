import { useState } from 'react'
import { useNavigate } from 'react-router'
import { addWithDetails } from '../lib/providers'
import { statusLabel } from '../lib/labels'
import { useTint } from '../lib/tint'
import type { Meta, Status } from '../lib/types'
import { Dialog, metaLine, Poster, StatusSelect, toast, toastError } from './ui'

/** Details of a title that isn't in the library yet. */
export function AddDialog({ meta, onClose }: { meta: Meta; onClose: () => void }) {
  const [status, setStatus] = useState<Status>('want')
  const [busy, setBusy] = useState(false)
  const nav = useNavigate()
  const add = async () => {
    setBusy(true)
    let id
    try { id = await addWithDetails(meta, status) } catch (e) { toastError(e); return setBusy(false) }
    toast(`${meta.title} added to ${statusLabel(status, meta.mediaType)}`)
    onClose()
    if (status !== 'want') nav(`/title/${encodeURIComponent(id)}`)
  }
  return (
    <Dialog title={meta.title} tint={useTint(meta)} onClose={onClose}>
      <div className="preview">
        <Poster meta={meta} big />
        <div>
          <p>{metaLine(meta)}{meta.score ? `. Public score ${meta.score.toFixed(1)}` : ''}</p>
          {!!meta.genres.length && <p className="muted">{meta.genres.join(', ')}</p>}
          <p className="description">{meta.description ?? 'No description available.'}</p>
        </div>
      </div>
      <footer>
        <StatusSelect value={status} type={meta.mediaType} onChange={setStatus} label="Add as" />
        <button className="primary" data-autofocus onClick={add} disabled={busy}>{busy ? 'Adding' : 'Add to library'}</button>
      </footer>
    </Dialog>
  )
}
