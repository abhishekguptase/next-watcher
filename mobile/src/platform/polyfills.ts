import { decodeHTML } from 'entities'
import * as Crypto from 'expo-crypto'

/* Browser features the shared code relies on that React Native leaves out. */
const g = globalThis as any

g.crypto ??= {}
g.crypto.randomUUID ??= Crypto.randomUUID
g.crypto.getRandomValues ??= Crypto.getRandomValues
g.crypto.subtle ??= { digest: (how: string, data: BufferSource) => Crypto.digest(how as Crypto.CryptoDigestAlgorithm, data) }

/** Only ever asked for the text of a description. */
g.DOMParser ??= class {
  parseFromString(html: string) { return { body: { textContent: decodeHTML(html.replace(/<[^>]*>/g, '')) } } }
}

AbortSignal.timeout ??= (ms: number) => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal }
AbortSignal.any ??= (all: Iterable<AbortSignal>) => {
  const c = new AbortController()
  for (const s of all) { if (s.aborted) c.abort(); else s.addEventListener('abort', () => c.abort()) }
  return c.signal
}
AbortSignal.prototype.throwIfAborted ??= function (this: AbortSignal) { if (this.aborted) throw new Error('Aborted') }
