import type { Item, Meta } from '../src/lib/types'

export const meta = (p: Partial<Meta> = {}): Meta => ({
  source: 'tvmaze', sourceId: '1', mediaType: 'tv', title: 'Show', genres: ['Drama'],
  seasons: [3, 2], total: 5, unitMinutes: 50, finished: true, ...p,
})
export const item = (p: Partial<Item> = {}): Item => ({
  ...meta(p), id: 'a', status: 'want', progress: 0, timesCompleted: 0, review: '', notes: '',
  favourite: false, addedAt: 0, updatedAt: 0, deleted: false, dirty: 0, ...p,
})
