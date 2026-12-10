import { describe, expect, it } from 'vitest'
import { explain, IP_ENDPOINTS, lookup, type Lookup } from './myip'

const answer = (body: string, ok = true) => async () => ({ ok, text: async () => body })

describe('lookup', () => {
  it('asks the endpoint of the family, without cookies, referrer or cache', async () => {
    const calls: [string, RequestInit][] = []
    await lookup(6, async (url, init) => {
      calls.push([url, init])
      return { ok: true, text: async () => '2001:db8::7\n' }
    })
    expect(calls).toHaveLength(1)
    expect(calls[0][0]).toBe(IP_ENDPOINTS[6])
    expect(calls[0][1]).toMatchObject({ cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' })
    expect(calls[0][1].body).toBeUndefined()
  })

  it('gives the address in its standard spelling', async () => {
    expect(await lookup(4, answer('203.0.113.7\n'))).toEqual({ state: 'found', address: '203.0.113.7' })
    expect(await lookup(6, answer('2001:0DB8:0:0:0:0:0:7\n'))).toEqual({ state: 'found', address: '2001:db8::7' })
  })

  it('does not show an answer that is not an address of that family', async () => {
    expect(await lookup(4, answer('<html>blocked by your provider</html>'))).toEqual({ state: 'wrong' })
    expect(await lookup(4, answer('2001:db8::7'))).toEqual({ state: 'wrong' })
    expect(await lookup(6, answer('203.0.113.7'))).toEqual({ state: 'wrong' })
    expect(await lookup(4, answer('203.0.113.7', false))).toEqual({ state: 'wrong' })
  })

  it('reports a request that fails or takes too long as unreachable', async () => {
    const failing = async () => {
      throw new TypeError('Failed to fetch')
    }
    expect(await lookup(6, failing)).toEqual({ state: 'unreachable' })
    const hanging = (_url: string, init: RequestInit) =>
      new Promise<never>((_resolve, reject) => init.signal?.addEventListener('abort', () => reject(new Error('aborted'))))
    expect(await lookup(4, hanging, 10)).toEqual({ state: 'unreachable' })
  })
})

describe('explain', () => {
  const found: Lookup = { state: 'found', address: '203.0.113.7' }
  const gone: Lookup = { state: 'unreachable' }

  it('shows the address', () => {
    expect(explain(4, found, gone)).toBe('203.0.113.7')
  })

  it('says the connection lacks a family when the other one answered', () => {
    expect(explain(6, gone, found)).toBe('No IPv6 address: your connection does not use IPv6.')
  })

  it('says the service could not be asked when neither answered', () => {
    expect(explain(4, gone, gone)).toContain('No answer')
    expect(explain(6, gone, { state: 'wrong' })).toContain('No answer')
  })

  it('flags an answer that is not an address', () => {
    expect(explain(4, { state: 'wrong' }, found)).toContain('not an IPv4 address')
  })
})
