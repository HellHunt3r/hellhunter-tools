import { describe, expect, it } from 'vitest'
import { buildToken, decodeJwt, exampleToken, relativeTime } from './jwt'

// Tokens are built here, not written out: a literal token in the source
// looks like a leaked credential to a secret scanner.
const NOW = Date.UTC(2026, 10, 24, 12, 0, 0)
const SECONDS = NOW / 1000
const HEADER = { alg: 'RS256', typ: 'JWT', kid: 'key-1' }
const token = (payload: unknown, header: unknown = HEADER) => buildToken(header, payload)
const decoded = (input: string) => {
  const result = decodeJwt(input, NOW)
  if (!result.ok) throw new Error(result.error)
  return result.value
}
const error = (input: string) => {
  const result = decodeJwt(input, NOW)
  return result.ok ? 'no error' : result.error
}

describe('decodeJwt', () => {
  it('shows header and payload as indented JSON', () => {
    const jwt = decoded(token({ sub: 'user-1', name: 'Zoë 日本', roles: ['a', 'b'] }))
    expect(JSON.parse(jwt.header)).toEqual(HEADER)
    expect(JSON.parse(jwt.payload)).toEqual({ sub: 'user-1', name: 'Zoë 日本', roles: ['a', 'b'] })
    expect(jwt.payload).toContain('\n  "sub": "user-1"')
    expect(jwt.algorithm).toBe('RS256')
    expect(jwt.signature).not.toBe('')
  })

  it('accepts surrounding space and a leading "Bearer"', () => {
    const plain = token({ sub: 'a' })
    expect(decoded(`  Bearer ${plain}\n`).payload).toBe(decoded(plain).payload)
  })

  it('reads the time claims as times', () => {
    const jwt = decoded(token({ iat: SECONDS - 60, nbf: SECONDS - 60, exp: SECONDS + 3600, auth_time: SECONDS - 120 }))
    expect(jwt.times.map((t) => t.claim)).toEqual(['iat', 'nbf', 'exp', 'auth_time'])
    expect(jwt.times.find((t) => t.claim === 'exp')?.time).toBe(NOW + 3600_000)
    expect(jwt.status).toBe('valid')
  })

  it('marks an expired token, from the very second it expires', () => {
    expect(decoded(token({ exp: SECONDS - 1 })).status).toBe('expired')
    expect(decoded(token({ exp: SECONDS })).status).toBe('expired')
    expect(decoded(token({ exp: SECONDS + 1 })).status).toBe('valid')
  })

  it('marks a token that is not valid yet, and one without an expiry', () => {
    expect(decoded(token({ nbf: SECONDS + 60, exp: SECONDS + 3600 })).status).toBe('notYet')
    expect(decoded(token({ sub: 'a' })).status).toBe('noExpiry')
  })

  it('does not treat a time claim that is not a number as a time', () => {
    const jwt = decoded(token({ exp: 'tomorrow', iat: 1e300 }))
    expect(jwt.times.map((t) => t.time)).toEqual([null, null])
    expect(jwt.status).toBe('noExpiry')
  })

  it('reads an unsigned token and a payload that is not an object', () => {
    const unsigned = token({ sub: 'a' }, { alg: 'none' }).replace(/\.[^.]*$/, '.')
    expect(decoded(unsigned).signature).toBe('')
    expect(decoded(token('just text')).payload).toBe('"just text"')
  })

  it('says what is wrong with broken input', () => {
    const good = token({ sub: 'a' })
    const [header, payload, signature] = good.split('.')
    expect(error('  ')).toBe('Paste a token to read it.')
    expect(error('hello')).toContain('this has no dot')
    expect(error(`${header}.${payload}`)).toContain('this has 2 parts')
    expect(error(`${header}.${payload}.${signature}.x.y`)).toContain('encrypted (JWE)')
    expect(error(`${header}.pay load.${signature}`)).toContain('no spaces')
    expect(error(`${header}.!!!.${signature}`)).toContain('The payload is not Base64 URL-safe text')
    expect(error(`.${payload}.${signature}`)).toBe('The header is empty.')
    expect(error(`${header}.${payload.slice(0, -3)}.${signature}`)).toContain('The payload decodes, but it is not JSON')
    expect(error(`${header}.__79.${signature}`)).toContain('bytes that are not text')
    expect(error(token({ sub: 'a' }, ['not', 'an', 'object']))).toContain('not an object')
  })
})

describe('exampleToken', () => {
  it('decodes and is within its time', () => {
    expect(decoded(exampleToken(NOW)).status).toBe('valid')
  })
})

describe('relativeTime', () => {
  it('uses the largest unit that fits', () => {
    expect(relativeTime(NOW - 3 * 3600_000, NOW)).toBe('3 hours ago')
    expect(relativeTime(NOW + 5 * 60_000, NOW)).toBe('in 5 minutes')
    expect(relativeTime(NOW - 40 * 86400_000, NOW)).toBe('last month')
    expect(relativeTime(NOW + 1000, NOW)).toBe('in 1 second')
    expect(relativeTime(NOW, NOW)).toBe('now')
  })
})
