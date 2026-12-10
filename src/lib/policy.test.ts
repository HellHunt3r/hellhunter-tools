import { describe, expect, it } from 'vitest'
// The server's configuration as text (Vite's ?raw), so the test needs no file access.
import conf from '../../nginx/security-headers.conf?raw'
import site from '../../nginx/site.conf?raw'
import { POLICY, policyHeader, WORKER_POLICY } from './policy'
import { serverOrigins } from './tools'

describe('the policy shown on the privacy page', () => {
  it('is the one the web server sends', () => {
    const sent = /^add_header Content-Security-Policy "([^"]+)" always;$/m.exec(conf)?.[1]
    expect(policyHeader()).toBe(sent)
  })

  it('allows requests to the tools marked as asking the server, and to nothing else', () => {
    const connect = POLICY.find((d) => d.name === 'connect-src')!
    expect(connect.value.split(' ')).toEqual(serverOrigins())
  })

  it('shows the service worker’s own policy as the web server sends it', () => {
    const block = /location = \/sw\.js \{[^}]*\}/.exec(site)?.[0] ?? ''
    const sent = /add_header Content-Security-Policy "([^"]+)" always;/.exec(block)?.[1]
    expect(policyHeader(WORKER_POLICY)).toBe(sent)
  })

  it('lets the service worker ask this site and nothing else', () => {
    expect(WORKER_POLICY.map((d) => `${d.name} ${d.value}`)).toEqual([
      "default-src 'none'",
      "connect-src 'self'",
      "frame-ancestors 'none'",
    ])
  })

  it('explains every directive', () => {
    for (const directive of [...POLICY, ...WORKER_POLICY]) expect(directive.meaning.length).toBeGreaterThan(10)
  })
})
