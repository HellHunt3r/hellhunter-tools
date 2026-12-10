/** Reads a JSON Web Token (RFC 7519): header, payload and the time claims.
 * Decode only. The signature is not checked, because that needs the key,
 * and a key must not be typed into a web page. */

import { base64ToBytes, bytesToBase64, utf8Decode, utf8Encode, type Result } from './encoding.ts'

/** The claims that hold a time, as seconds since 1970 (RFC 7519, OpenID Connect). */
const TIME_CLAIMS: Record<string, string> = {
  iat: 'Issued at',
  nbf: 'Not valid before',
  exp: 'Expires',
  auth_time: 'Signed in at',
}

export interface TimeClaim {
  claim: string
  label: string
  /** The time in milliseconds, or null when the value is not a usable time. */
  time: number | null
}

export type JwtStatus = 'expired' | 'notYet' | 'valid' | 'noExpiry'

export interface DecodedJwt {
  /** Header and payload as indented JSON. */
  header: string
  payload: string
  algorithm: string | null
  /** The signature as it stands in the token; empty for an unsigned token. */
  signature: string
  times: TimeClaim[]
  /** What the time claims say at `now`. Says nothing about the signature. */
  status: JwtStatus
}

const PART_NAMES = ['header', 'payload']

function readPart(part: string, name: string): Result<unknown> {
  if (part === '') return { ok: false, error: `The ${name} is empty.` }
  const bytes = base64ToBytes(part)
  if (!bytes.ok || /[\s=+/]/.test(part)) {
    return { ok: false, error: `The ${name} is not Base64 URL-safe text, so this is not a JWT or it was cut off.` }
  }
  const text = utf8Decode(bytes.value)
  if (!text.ok) return { ok: false, error: `The ${name} decodes to bytes that are not text.` }
  try {
    return { ok: true, value: JSON.parse(text.value) }
  } catch {
    return { ok: false, error: `The ${name} decodes, but it is not JSON. The token may be cut off.` }
  }
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

export function decodeJwt(input: string, now: number = Date.now()): Result<DecodedJwt> {
  // A token copied from a request header often still has "Bearer " in front.
  const token = input.trim().replace(/^Bearer\s+/i, '')
  if (token === '') return { ok: false, error: 'Paste a token to read it.' }
  if (/\s/.test(token)) return { ok: false, error: 'A JWT has no spaces or line breaks inside it.' }

  const parts = token.split('.')
  if (parts.length === 5) {
    return { ok: false, error: 'This token has five parts: it is encrypted (JWE). Only the holder of the key can read it.' }
  }
  if (parts.length !== 3) {
    const found = parts.length === 1 ? 'no dot' : `${parts.length} parts`
    return { ok: false, error: `A JWT has three parts separated by dots (header.payload.signature); this has ${found}.` }
  }

  const [header, payload] = PART_NAMES.map((name, i) => readPart(parts[i], name))
  if (!header.ok) return header
  if (!payload.ok) return payload
  if (!isObject(header.value)) return { ok: false, error: 'The header is JSON, but not an object.' }

  const claims = isObject(payload.value) ? payload.value : {}
  const times: TimeClaim[] = Object.keys(TIME_CLAIMS)
    .filter((claim) => claim in claims)
    .map((claim) => {
      const seconds = claims[claim]
      const time = typeof seconds === 'number' && Number.isFinite(seconds) ? seconds * 1000 : null
      // Outside what a date can hold (about ±275,000 years) is not a time either.
      return { claim, label: TIME_CLAIMS[claim], time: time !== null && Math.abs(time) <= 8.64e15 ? time : null }
    })
  const at = (claim: string) => times.find((t) => t.claim === claim)?.time ?? null
  const exp = at('exp')
  const nbf = at('nbf')
  const status: JwtStatus =
    exp !== null && exp <= now ? 'expired' : nbf !== null && nbf > now ? 'notYet' : exp !== null ? 'valid' : 'noExpiry'

  return {
    ok: true,
    value: {
      header: JSON.stringify(header.value, null, 2),
      payload: JSON.stringify(payload.value, null, 2),
      algorithm: typeof header.value.alg === 'string' ? header.value.alg : null,
      signature: parts[2],
      times,
      status,
    },
  }
}

/** A token from a header and a payload, with a made-up signature. For the
 * example on the page and for tests; it proves nothing to anyone. */
export function buildToken(header: unknown, payload: unknown, signature = 'example-signature-not-real'): string {
  const part = (value: unknown) => bytesToBase64(utf8Encode(JSON.stringify(value)), { urlSafe: true })
  return `${part(header)}.${part(payload)}.${bytesToBase64(utf8Encode(signature), { urlSafe: true })}`
}

export function exampleToken(now: number = Date.now()): string {
  const seconds = Math.floor(now / 1000)
  return buildToken(
    { alg: 'HS256', typ: 'JWT' },
    { sub: '1234567890', name: 'Example User', admin: false, iat: seconds - 600, exp: seconds + 3000 },
  )
}

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 86400],
  ['month', 30 * 86400],
  ['day', 86400],
  ['hour', 3600],
  ['minute', 60],
  ['second', 1],
]

/** "3 hours ago", "in 5 minutes": how far `time` is from `now`, in the
 * largest unit that fits. */
export function relativeTime(time: number, now: number): string {
  const seconds = Math.round((time - now) / 1000)
  const [unit, size] = UNITS.find(([, s]) => Math.abs(seconds) >= s) ?? UNITS[UNITS.length - 1]
  return new Intl.RelativeTimeFormat('en', { numeric: 'auto' }).format(Math.trunc(seconds / size), unit)
}
