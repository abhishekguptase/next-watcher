import type { Meta } from '../types'

export class ProviderError extends Error {}

export async function getJson<T>(name: string, url: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    const timeout = AbortSignal.timeout(15000)
    res = await fetch(url, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout })
  } catch (e) {
    if (init?.signal?.aborted) throw e
    throw new ProviderError(`Couldn't reach ${name}. Check your connection and try again.`)
  }
  if (res.status === 429) throw new ProviderError(`${name} is limiting requests. Wait a minute and try again.`)
  if (res.status === 401) throw new ProviderError(`${name} rejected the API key. Check it in Settings.`)
  if (!res.ok) throw new ProviderError(`${name} returned an error (${res.status}). Try again later.`)
  return res.json()
}

const GENRES: Record<string, string> = {
  'Science-Fiction': 'Sci-Fi', 'Science Fiction': 'Sci-Fi', 'Sci-Fi & Fantasy': 'Sci-Fi', 'War & Politics': 'War',
}
export const normaliseGenres = (g: string[]) => [...new Set(g.map(x => GENRES[x] ?? x))]

export function plainText(html: string | null | undefined) {
  if (!html) return undefined
  const text = html.replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n')
  // DOMParser decodes entities without running anything.
  return new DOMParser().parseFromString(text, 'text/html').body.textContent!.replace(/\n{3,}/g, '\n\n').trim() || undefined
}

export interface Suggestion { meta: Meta; /** Title in the library that led here. */ because?: string }
