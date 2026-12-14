/** Splits a URL into its parts, as a browser reads it (the URL standard,
 * through the browser's own `URL`), with the query string as decoded
 * parameters and an internationalised host name in both of its forms.
 * `URL` only says that something is invalid, so the checks here find out
 * what, for the page to say. Nothing here asks the network. */

import type { Result } from './encoding.ts'
import { inspect } from './unicode.ts'

export interface Param {
  /** Name and value decoded: percent encoding read as UTF-8, "+" as a space. */
  name: string
  value: string
  /** True when the name or value is not valid percent encoding; it is then
   * given as written. */
  broken: boolean
  /** True when the value is itself a URL, as in a redirect link. */
  isUrl: boolean
}

export interface ParsedUrl {
  /** The whole URL as a browser writes it. */
  href: string
  /** False when that differs from what was typed (upper case in the host,
   * a default port, "..", characters that had to be encoded). */
  asWritten: boolean
  scheme: string
  /** Decoded; empty when the URL has none. */
  username: string
  password: string
  /** As it is sent: lower case, an internationalised name in its "xn--"
   * form, an IPv6 address in brackets. Empty for a URL without a host. */
  host: string
  /** The host with its "xn--" labels decoded, when it has any. */
  hostUnicode: string | null
  /** What the host's letters mix, per label that mixes alphabets:
   * "Latin with 1 Cyrillic letter: а (U+0430)". */
  mixed: string[]
  /** The port that is written, or empty. */
  port: string
  /** The port the scheme uses when none is written, if it has one. */
  defaultPort: string | null
  path: string
  /** Query and fragment without their "?" and "#". */
  query: string
  fragment: string
  params: Param[]
  /** The parameters in the fragment, when it holds any: a sign-in link
   * often carries its token there. */
  fragmentParams: Param[]
}

const ok = <T>(value: T): Result<T> => ({ ok: true, value })
const fail = <T = never>(error: string): Result<T> => ({ ok: false, error })

const DEFAULT_PORTS: Record<string, string> = { http: '80', https: '443', ws: '80', wss: '443', ftp: '21' }

/** The schemes whose URLs must have a host (the standard's "special" ones). */
const WITH_HOST = new Set(Object.keys(DEFAULT_PORTS))

const SCHEME = /^([a-zA-Z][a-zA-Z0-9+.-]*):/

// ── Punycode (RFC 3492) ─────────────────────────────────────────

/** The text of one "xn--" label, without the "xn--". Null when it is not
 * valid Punycode. */
export function punycodeDecode(input: string): string | null {
  const base = 36
  const tMin = 1
  const tMax = 26
  const out: number[] = []
  const dash = input.lastIndexOf('-')
  for (let j = 0; j < dash; j++) {
    const code = input.charCodeAt(j)
    if (code >= 128) return null
    out.push(code)
  }
  let n = 128
  let i = 0
  let bias = 72
  let at = dash > 0 ? dash + 1 : 0
  while (at < input.length) {
    const before = i
    let weight = 1
    for (let k = base; ; k += base) {
      if (at >= input.length) return null
      const c = input.charCodeAt(at++)
      const digit = c >= 48 && c < 58 ? c - 22 : c >= 97 && c < 123 ? c - 97 : c >= 65 && c < 91 ? c - 65 : -1
      if (digit < 0) return null
      i += digit * weight
      const t = k <= bias ? tMin : k >= bias + tMax ? tMax : k - bias
      if (digit < t) break
      weight *= base - t
    }
    const length = out.length + 1
    let delta = before === 0 ? Math.floor((i - before) / 700) : (i - before) >> 1
    delta += Math.floor(delta / length)
    let k = 0
    while (delta > ((base - tMin) * tMax) >> 1) {
      delta = Math.floor(delta / (base - tMin))
      k += base
    }
    bias = k + Math.floor(((base - tMin + 1) * delta) / (delta + 38))
    n += Math.floor(i / length)
    i %= length
    if (n > 0x10ffff || (n >= 0xd800 && n <= 0xdfff)) return null
    out.splice(i++, 0, n)
  }
  return String.fromCodePoint(...out)
}

/** A host name with its "xn--" labels decoded. Null when it has none, or
 * when one of them is not valid. */
export function hostToUnicode(host: string): string | null {
  const labels = host.split('.')
  if (!labels.some((label) => label.startsWith('xn--'))) return null
  const decoded = labels.map((label) => (label.startsWith('xn--') ? punycodeDecode(label.slice(4)) : label))
  return decoded.includes(null) ? null : decoded.join('.')
}

// ── The parts ───────────────────────────────────────────────────

/** Percent encoding read as UTF-8; null when it is not valid. */
function decode(text: string): string | null {
  try {
    return decodeURIComponent(text)
  } catch {
    return null
  }
}

function isUrl(text: string): boolean {
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\/\S+$/.test(text)) return false
  try {
    new URL(text)
    return true
  } catch {
    return false
  }
}

/** The parameters of a query string (without its "?"), in the order they
 * stand in, with repeated names kept. */
export function queryParams(query: string): Param[] {
  return query
    .split('&')
    .filter((piece) => piece !== '')
    .map((piece) => {
      const equals = piece.indexOf('=')
      const rawName = equals < 0 ? piece : piece.slice(0, equals)
      const rawValue = equals < 0 ? '' : piece.slice(equals + 1)
      // A form writes a space as "+"; a real plus sign arrives as %2B.
      const name = decode(rawName.replaceAll('+', ' '))
      const value = decode(rawValue.replaceAll('+', ' '))
      const shown = value ?? rawValue
      return { name: name ?? rawName, value: shown, broken: name === null || value === null, isUrl: isUrl(shown) }
    })
}

/** The parameters a fragment (without its "#") holds: the whole of it when
 * it is written like a query string ("access_token=…&token_type=bearer"),
 * or what follows a "?" in it ("/route?tab=2"). None for a plain fragment
 * such as "section-2". */
export function fragmentParams(fragment: string): Param[] {
  const mark = fragment.indexOf('?')
  const text = mark < 0 ? fragment : fragment.slice(mark + 1)
  return text.includes('=') ? queryParams(text) : []
}

/** Why a browser cannot read `input`, which starts with a scheme that needs
 * a host. */
function whyNot(input: string, scheme: string): string {
  const rest = input.slice(scheme.length + 1).replace(/^[/\\]*/, '')
  const authority = rest.split(/[/\\?#]/)[0]
  const hostPort = authority.slice(authority.lastIndexOf('@') + 1)
  if (hostPort === '') return `There is no host after “${scheme}:”.`

  let host = hostPort
  let port: string | null = null
  if (hostPort.startsWith('[')) {
    const close = hostPort.indexOf(']')
    if (close < 0) return 'The IPv6 address starts with “[” but has no closing “]”.'
    host = hostPort.slice(0, close + 1)
    const after = hostPort.slice(close + 1)
    if (after !== '' && !after.startsWith(':')) return `After the IPv6 address in brackets only a port can follow, not “${after}”.`
    port = after === '' ? null : after.slice(1)
  } else if (hostPort.includes(':')) {
    const colon = hostPort.lastIndexOf(':')
    host = hostPort.slice(0, colon)
    port = hostPort.slice(colon + 1)
  }

  if (host === '') return 'There is no host before the port.'
  if (host.includes(':') && !host.startsWith('[')) {
    return 'The host has more than one colon. An IPv6 address must stand in square brackets.'
  }
  if (port !== null && !/^\d*$/.test(port)) return `The port “${port}” is not a number.`
  if (port !== null && Number(port) > 65535) return `The port ${port} is too large: the highest is 65535.`
  if (host.startsWith('[')) return `“${host.slice(1, -1)}” is not a valid IPv6 address.`
  const bad = /[\s"<>^`{|}%]/.exec(host)
  if (bad) return `The host “${host}” contains “${bad[0]}”, which a host name cannot have.`
  return `“${host}” is not a valid host name or address.`
}

export function parseUrl(input: string): Result<ParsedUrl> {
  const text = input.trim()
  if (text === '') return fail('Paste a URL to read it.')
  if (/\s/.test(text)) return fail('A URL has no spaces or line breaks inside it. A space is written as %20.')

  const scheme = SCHEME.exec(text)?.[1].toLowerCase()
  if (!scheme) {
    return fail(
      text.startsWith('//')
        ? 'This starts with “//” and has no scheme before it, such as “https:”.'
        : 'This has no scheme at the start, such as “https:” followed by two slashes.',
    )
  }
  // "example.com:8080/path" and "localhost:3000": a host and a port, which
  // a browser would read as a scheme called "example.com".
  const afterScheme = text.slice(scheme.length + 1)
  if (!afterScheme.startsWith('//') && (scheme.includes('.') || /^\d{1,5}([/?#]|$)/.test(afterScheme))) {
    return fail(`This has no scheme at the start: “${scheme}” before the colon looks like a host. Put “https:” and two slashes in front.`)
  }

  let url: URL
  try {
    url = new URL(text)
  } catch {
    return fail(WITH_HOST.has(scheme) ? whyNot(text, scheme) : 'A browser cannot read this as a URL.')
  }

  const host = url.hostname
  const hostUnicode = hostToUnicode(host)
  const query = url.search.slice(1)
  const fragment = url.hash.slice(1)
  return ok({
    href: url.href,
    asWritten: url.href === text,
    scheme,
    username: decode(url.username) ?? url.username,
    password: decode(url.password) ?? url.password,
    host,
    hostUnicode,
    mixed: inspect(hostUnicode ?? host).mixed.map((word) => word.note),
    port: url.port,
    defaultPort: DEFAULT_PORTS[scheme] ?? null,
    path: url.pathname,
    query,
    fragment,
    params: queryParams(query),
    fragmentParams: fragmentParams(fragment),
  })
}

/** A URL from its pieces, each as it is written in a URL. For the example
 * on the page and for tests. */
export function buildUrl(parts: { scheme: string; host: string; path?: string; query?: string; fragment?: string }): string {
  const query = parts.query ? `?${parts.query}` : ''
  const fragment = parts.fragment ? `#${parts.fragment}` : ''
  return `${parts.scheme}://${parts.host}${parts.path ?? '/'}${query}${fragment}`
}

/** A link as a newsletter or a login page writes it: an internationalised
 * host, a port, tracking parameters and a link to go on to, which carries
 * a token. All made up; ".example" is a name nobody can register. */
export function exampleUrl(): string {
  const next = buildUrl({ scheme: 'https', host: 'shop.example', path: '/account', query: 'token=4f9c2a71' })
  return buildUrl({
    scheme: 'https',
    host: 'bücher.example:8443',
    path: '/search/new%20titles',
    query: `q=caf%C3%A9+au+lait&utm_source=newsletter&utm_campaign=spring&next=${encodeURIComponent(next)}`,
    fragment: 'results',
  })
}
