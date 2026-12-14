import { describe, expect, it } from 'vitest'
import { pagePaths, resolveRoute } from './routes'
import { editDistance, suggestPage } from './suggest'
import { TOOLS, type Tool } from './tools'

const path = (typed: string) => suggestPage(typed)?.path ?? null

describe('edit distance', () => {
  it('counts added, dropped and replaced letters', () => {
    expect(editDistance('uuid', 'uuid')).toBe(0)
    expect(editDistance('uiid', 'uuid')).toBe(1)
    expect(editDistance('uid', 'uuid')).toBe(1)
    expect(editDistance('uuidd', 'uuid')).toBe(1)
    expect(editDistance('', 'ip')).toBe(2)
    expect(editDistance('kitten', 'sitting')).toBe(3)
  })
})

describe('the page suggested for an address without one', () => {
  it('forgives a typing mistake in a tool’s address', () => {
    expect(path('/uiid')).toBe('/uuid')
    expect(path('/pasword')).toBe('/password')
    expect(path('/subnte')).toBe('/subnet')
    expect(path('/bse64')).toBe('/base64')
    expect(path('/jtw')).toBe(null) // two mistakes in three letters
    expect(path('/jwtt')).toBe('/jwt')
  })

  it('knows a tool by a keyword', () => {
    expect(path('/guid')).toBe('/uuid')
    expect(path('/sha256')).toBe('/hash')
    expect(path('/cidr')).toBe('/subnet')
    expect(path('/json-web-token')).toBe('/jwt')
  })

  it('completes the start of an address, and cuts what follows one', () => {
    expect(path('/pass')).toBe('/password')
    expect(path('/uuid-generator')).toBe('/uuid')
    expect(path('/unic')).toBe('/unicode')
  })

  it('suggests the pages that are not tools', () => {
    expect(path('/privcy')).toBe('/privacy')
    expect(path('/abuot')).toBe('/about')
    expect(path('/changelog.html')).toBe('/changelog')
  })

  it('reads the last part of the path, whatever its case', () => {
    expect(path('/tools/UIID/')).toBe('/uuid')
    expect(path('/Hash.html')).toBe('/hash')
  })

  it('suggests nothing when nothing is close', () => {
    expect(path('/')).toBe(null)
    expect(path('/xy')).toBe(null) // two letters from /ip, as almost anything is
    expect(path('/no-such-page')).toBe(null)
    expect(path('/wp-login.php')).toBe(null)
    expect(path('/.env')).toBe(null)
  })

  it('carries the tool, so its mark can be shown', () => {
    expect(suggestPage('/ipp')?.tool?.asksServer).toBeDefined()
    expect(suggestPage('/privcy')?.tool).toBeUndefined()
  })

  it('never suggests a planned tool', () => {
    const planned: Tool = { ...TOOLS[0], slug: 'qrcode', name: 'QR code', keywords: ['qr'], ready: false }
    expect(suggestPage('/qrcode', [planned])).toBe(null)
    expect(suggestPage('/qr', [planned])).toBe(null)
  })

  it('suggests only pages that exist', () => {
    for (const typed of ['/uiid', '/guid', '/pass', '/privcy', '/abuot']) {
      const suggestion = suggestPage(typed)!
      expect(pagePaths()).toContain(suggestion.path)
      expect(resolveRoute(suggestion.path).page).not.toBe('notFound')
    }
  })
})
