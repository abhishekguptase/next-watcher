import { randomUUID } from 'expo-crypto'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import type { TextInputProps } from 'react-native'
import { TYPE_LABEL } from '@lib/labels'
import { isReading } from '@lib/progress'
import { addItem } from '@lib/store'
import { MEDIA_TYPES, type MediaType } from '@lib/types'
import { Btn, Chips, Field, Page } from '@/ui/base'
import { toast, toastError } from '@/ui/host'

const BLANK = { title: '', count: '', release: '', year: '', minutes: '', genres: '', poster: '', description: '' }

export default function Manual() {
  const params = useLocalSearchParams<{ title?: string }>()
  const [f, setF] = useState({ ...BLANK, title: params.title ?? '' }), [type, setType] = useState<MediaType>('movie'), [error, setError] = useState<{ field: string; text: string }>()
  const field = (k: keyof typeof BLANK, label: string, placeholder: string, more: TextInputProps & { area?: boolean } = {}) =>
    <Field label={label} placeholder={placeholder} value={f[k]} onChangeText={v => { setF(s => ({ ...s, [k]: v })); setError(undefined) }} error={error?.field === k ? error.text : undefined} {...more} />
  const save = async () => {
    const list = (s: string) => s.split(',').map(x => x.trim()).filter(Boolean), title = f.title.trim(), poster = f.poster.trim(), release = f.release.trim()
    if (!title) return setError({ field: 'title', text: 'Enter a title.' })
    const counts = type === 'movie' ? [] : list(f.count).map(Number)
    if (counts.some(n => !Number.isInteger(n) || n < 1)) return setError({ field: 'count', text: 'Use whole numbers separated by commas, such as 10, 8, 8.' })
    if (type === 'movie' && release && !(/^\d{4}-\d\d-\d\d$/.test(release) && !Number.isNaN(Date.parse(release)))) return setError({ field: 'release', text: 'Write the date as year-month-day, such as 2027-03-14.' })
    if (poster && !/^https?:\/\//i.test(poster)) return setError({ field: 'poster', text: 'Start the link with https://' })
    const total = type === 'movie' ? 1 : counts.length ? counts.reduce((a, b) => a + b, 0) : undefined
    const id = await addItem({
      source: 'manual', sourceId: randomUUID(), mediaType: type, title, year: Number(f.year) || undefined, genres: list(f.genres), poster: poster || undefined, description: f.description.trim() || undefined, total,
      seasons: counts.length > 1 && !isReading(type) ? counts : undefined, unitMinutes: Number(f.minutes) || undefined, releaseDate: (type === 'movie' && release) || undefined, finished: total != null,
    }, 'want')
    toast(`${title} added to your library`)
    router.back(); router.push({ pathname: '/title/[id]', params: { id } })
  }
  const unit = type === 'movie' ? 'movie' : isReading(type) ? 'chapter' : 'episode'
  return (
    <Page close title="Add by hand" gap={16} footer={<Btn wide primary label="Add to library" onPress={() => void save().catch(toastError)} />}>
      <Chips label="Type" value={type} onChange={v => setType(v as MediaType)} options={MEDIA_TYPES.map(t => ({ value: t, label: TYPE_LABEL[t] }))} />
      {field('title', 'Title', 'Paddington in Peru', { maxLength: 300, autoFocus: !f.title })}
      {type !== 'movie' && field('count', isReading(type) ? 'Chapters, if finished' : 'Episodes in each season, if known', isReading(type) ? '120' : '10, 8, 8', { keyboardType: 'numbers-and-punctuation' })}
      {type === 'movie' && field('release', 'Release date', '2027-03-14', { keyboardType: 'numbers-and-punctuation', maxLength: 10 })}
      {field('year', 'Year', '2024', { keyboardType: 'number-pad', maxLength: 4 })}
      {field('minutes', `Minutes per ${unit}`, type === 'movie' ? '110' : isReading(type) ? '8' : '45', { keyboardType: 'number-pad', maxLength: 4 })}
      {field('genres', 'Genres', 'Drama, Mystery')}
      {field('poster', 'Poster link', 'https://example.com/poster.jpg', { keyboardType: 'url', autoCapitalize: 'none', autoCorrect: false })}
      {field('description', 'Description', "What it's about, in a sentence or two", { area: true })}
    </Page>
  )
}
