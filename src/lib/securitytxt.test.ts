import { describe, expect, it } from 'vitest'
// The file as text (Vite's ?raw), so the test needs no file access.
import text from '../../public/.well-known/security.txt?raw'
import { CONTACT_URL, REPO_URL } from './build'

/** /.well-known/security.txt (RFC 9116) is a file with a fixed end date, so
 * that the site's files stay the same for the same source. The date is
 * renewed by a commit, and this test says when that is due. */
describe('security.txt', () => {
  const fields = new Map(
    text
      .split('\n')
      .filter((line) => line.includes(': '))
      .map((line) => [line.slice(0, line.indexOf(': ')), line.slice(line.indexOf(': ') + 2)]),
  )

  it('names the private report, the contact page as its policy, and its own address', () => {
    expect(fields.get('Contact')).toBe(`${REPO_URL}/security/advisories/new`)
    expect(fields.get('Policy')).toBe(CONTACT_URL)
    expect(fields.get('Canonical')).toBe('https://tools.hellhunter.dev/.well-known/security.txt')
    expect(fields.get('Preferred-Languages')).toBe('en')
  })

  it('ends with a line break and has nothing but its five fields', () => {
    expect(text.endsWith('\n')).toBe(true)
    expect(text.trimEnd().split('\n')).toHaveLength(5)
    expect(fields.size).toBe(5)
  })

  it('has an end date that is not due for renewal', () => {
    const expires = fields.get('Expires') ?? ''
    expect(expires).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/)
    const days = (Date.parse(expires) - Date.now()) / 86_400_000
    // RFC 9116 recommends less than a year ahead.
    expect(days, 'Expires in public/.well-known/security.txt is more than a year ahead').toBeLessThan(366)
    expect(
      days,
      'Renew the end date: set Expires in public/.well-known/security.txt to about six months from today (docs/DEPLOY.md)',
    ).toBeGreaterThan(60)
  })
})
