/** What's my IP: asks this site's two endpoints for the address the request
 * came from. A browser cannot know its public address, so this is the one
 * tool that makes a network request. It sends nothing but the request
 * itself: no cookies, no referrer, nothing the visitor typed.
 *
 * ipv4.<site> has only an A record and ipv6.<site> only an AAAA record, so
 * each can be reached over one address family only, and each answers with
 * the address it saw, as plain text (nginx/site.conf). The Content Security
 * Policy allows requests to exactly these two addresses. */

import { formatAddress, parseAddress, type Family } from './ip.ts'

export const IP_ENDPOINTS: Record<Family, string> = {
  4: 'https://ipv4.tools.hellhunter.dev/',
  6: 'https://ipv6.tools.hellhunter.dev/',
}

export type Lookup =
  | { state: 'found'; address: string }
  /** No answer: no connection of that family, or the endpoint is out of reach. */
  | { state: 'unreachable' }
  /** An answer that is not an address of that family. */
  | { state: 'wrong' }

type Fetch = (url: string, init: RequestInit) => Promise<{ ok: boolean; text(): Promise<string> }>

export async function lookup(family: Family, fetchIt: Fetch = fetch, timeoutMs = 8000): Promise<Lookup> {
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), timeoutMs)
  try {
    const response = await fetchIt(IP_ENDPOINTS[family], {
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: abort.signal,
    })
    if (!response.ok) return { state: 'wrong' }
    const address = parseAddress(await response.text())
    if (!address.ok || address.value.family !== family) return { state: 'wrong' }
    return { state: 'found', address: formatAddress(address.value) }
  } catch {
    return { state: 'unreachable' }
  } finally {
    clearTimeout(timer)
  }
}

/** What to say for one family, given how the other one went. One family
 * out of reach while the other answers means the connection lacks it; both
 * out of reach means the service could not be asked at all. */
export function explain(family: Family, mine: Lookup, other: Lookup): string {
  const name = `IPv${family}`
  if (mine.state === 'found') return mine.address
  if (mine.state === 'wrong') return `The answer was not an ${name} address. Please report this.`
  if (other.state === 'found') return `No ${name} address: your connection does not use ${name}.`
  return 'No answer. You may be offline, or something on your device or network blocks the request.'
}
