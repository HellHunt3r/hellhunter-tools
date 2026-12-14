import { describe, expect, it } from 'vitest'
import { buildUrl, exampleUrl, fragmentParams, hostToUnicode, parseUrl, punycodeDecode, queryParams } from './url.ts'

function read(input: string) {
  const result = parseUrl(input)
  if (!result.ok) throw new Error(result.error)
  return result.value
}

function refused(input: string): string {
  const result = parseUrl(input)
  if (result.ok) throw new Error(`read as ${result.value.href}`)
  return result.error
}

describe('parseUrl', () => {
  it('splits a URL into its parts', () => {
    const url = read('https://user:p%40ss@example.com:8443/a/b.html?x=1&y=two#top')
    expect(url).toMatchObject({
      scheme: 'https',
      username: 'user',
      password: 'p@ss',
      host: 'example.com',
      hostUnicode: null,
      port: '8443',
      defaultPort: '443',
      path: '/a/b.html',
      query: 'x=1&y=two',
      fragment: 'top',
      asWritten: true,
      mixed: [],
    })
    expect(url.params.map((p) => [p.name, p.value])).toEqual([
      ['x', '1'],
      ['y', 'two'],
    ])
  })

  it('leaves out what the URL does not have', () => {
    expect(read('https://example.com/')).toMatchObject({ username: '', password: '', port: '', query: '', fragment: '', params: [] })
  })

  it('ignores space around the URL', () => {
    expect(read('  https://example.com/\n').asWritten).toBe(true)
  })

  it('says when a browser reads the URL differently from how it is written', () => {
    const url = read('HTTPS://Example.COM:443/a/../b')
    expect(url).toMatchObject({ href: 'https://example.com/b', asWritten: false, host: 'example.com', port: '', path: '/b' })
  })

  it('reads extra slashes as a browser does', () => {
    expect(read('https:///example.com/a')).toMatchObject({ href: 'https://example.com/a', asWritten: false })
  })

  it('shows an internationalised host in both forms', () => {
    const url = read('https://bücher.example/')
    expect(url.host).toBe('xn--bcher-kva.example')
    expect(url.hostUnicode).toBe('bücher.example')
    expect(read('https://xn--bcher-kva.example/').hostUnicode).toBe('bücher.example')
  })

  it('names the alphabets a host mixes', () => {
    // The second letter is the Cyrillic а.
    const url = read('https://pаypal.example/')
    expect(url.host).toMatch(/^xn--/)
    expect(url.mixed).toEqual(['Latin with 1 Cyrillic letter: а (U+0430)'])
    expect(read('https://bücher.example/').mixed).toEqual([])
  })

  it('reads the host after the @, not the name before it', () => {
    expect(read('https://paypal.com@evil.example/login')).toMatchObject({ username: 'paypal.com', host: 'evil.example' })
  })

  it('reads an IPv6 host and URLs without a host', () => {
    expect(read('http://[2001:db8::1]:8080/')).toMatchObject({ host: '[2001:db8::1]', port: '8080', defaultPort: '80' })
    expect(read('mailto:someone@example.com?subject=Hello%20there')).toMatchObject({
      scheme: 'mailto',
      host: '',
      defaultPort: null,
      path: 'someone@example.com',
      params: [{ name: 'subject', value: 'Hello there' }],
    })
    expect(read('file:///etc/hosts')).toMatchObject({ scheme: 'file', host: '', path: '/etc/hosts' })
  })

  it('says why something is not a URL', () => {
    expect(refused('')).toBe('Paste a URL to read it.')
    expect(refused('https://example.com/a b')).toMatch(/no spaces or line breaks/)
    expect(refused('example.com/path')).toMatch(/no scheme at the start/)
    expect(refused('//example.com/path')).toMatch(/starts with “\/\/”/)
    expect(refused('example.com:8080/path')).toMatch(/“example.com” before the colon looks like a host/)
    expect(refused('localhost:3000')).toMatch(/“localhost” before the colon looks like a host/)
    expect(refused('https://')).toBe('There is no host after “https:”.')
    expect(refused('https://:8080/')).toBe('There is no host before the port.')
    expect(refused('https://example.com:http/')).toBe('The port “http” is not a number.')
    expect(refused('https://example.com:70000/')).toBe('The port 70000 is too large: the highest is 65535.')
    expect(refused('https://[2001:db8::1/')).toMatch(/no closing “]”/)
    expect(refused('https://[2001:db8::zz]/')).toBe('“2001:db8::zz” is not a valid IPv6 address.')
    expect(refused('https://2001:db8::1/')).toMatch(/must stand in square brackets/)
    expect(refused('https://exa^mple.com/')).toBe('The host “exa^mple.com” contains “^”, which a host name cannot have.')
    expect(refused('https://1.2.3.999/')).toBe('“1.2.3.999” is not a valid host name or address.')
  })

  it('does not take a scheme without slashes for a host', () => {
    expect(read('tel:+15551234567').scheme).toBe('tel')
    expect(read('urn:isbn:0451450523').path).toBe('isbn:0451450523')
  })
})

describe('queryParams', () => {
  it('decodes names and values, with + as a space', () => {
    expect(queryParams('q=caf%C3%A9+au+lait&a%20b=1%2B1')).toMatchObject([
      { name: 'q', value: 'café au lait', broken: false },
      { name: 'a b', value: '1+1', broken: false },
    ])
  })

  it('keeps the order, repeated names and empty values', () => {
    expect(queryParams('a=1&b&a=2&c=&&d=x=y').map((p) => [p.name, p.value])).toEqual([
      ['a', '1'],
      ['b', ''],
      ['a', '2'],
      ['c', ''],
      ['d', 'x=y'],
    ])
  })

  it('gives a value that is not valid encoding as written', () => {
    expect(queryParams('a=%E0%A4%A&b=100%')).toMatchObject([
      { name: 'a', value: '%E0%A4%A', broken: true },
      { name: 'b', value: '100%', broken: true },
    ])
  })

  it('marks a value that is itself a URL', () => {
    const [next, plain] = queryParams('next=https%3A%2F%2Fexample.org%2Flogin%3Ftoken%3Dabc&x=https')
    expect(next).toMatchObject({ value: 'https://example.org/login?token=abc', isUrl: true })
    expect(plain.isUrl).toBe(false)
  })
})

describe('fragmentParams', () => {
  it('reads a fragment that is written like a query string', () => {
    const url = read('https://app.example/callback#access_token=abc%2B123&token_type=bearer&expires_in=3600')
    expect(url.params).toEqual([])
    expect(url.fragmentParams.map((p) => [p.name, p.value])).toEqual([
      ['access_token', 'abc+123'],
      ['token_type', 'bearer'],
      ['expires_in', '3600'],
    ])
  })

  it('reads what follows a question mark in the fragment', () => {
    expect(fragmentParams('/inbox?tab=2&next=https%3A%2F%2Fexample.org%2F')).toMatchObject([
      { name: 'tab', value: '2' },
      { name: 'next', value: 'https://example.org/', isUrl: true },
    ])
  })

  it('finds none in a plain fragment', () => {
    expect(fragmentParams('')).toEqual([])
    expect(fragmentParams('section-2')).toEqual([])
    expect(fragmentParams('/inbox/42')).toEqual([])
    expect(fragmentParams('/inbox?')).toEqual([])
    expect(read(exampleUrl()).fragmentParams).toEqual([])
  })
})

describe('punycode', () => {
  it('decodes the labels a browser writes', () => {
    for (const host of ['münchen.example', 'bücher.example', '日本語.example', 'пример.example', 'a-ü-b.example', 'ü.example']) {
      const ascii = new URL(`https://${host}/`).hostname
      expect(ascii).not.toBe(host)
      expect(hostToUnicode(ascii)).toBe(host)
    }
  })

  it('knows the samples of RFC 3492', () => {
    expect(punycodeDecode('egbpdaj6bu4bxfgehfvwxn')).toBe('ليهمابتكلموشعربي؟')
    expect(punycodeDecode('PorqunopuedensimplementehablarenEspaol-fmd56a')).toBe('PorquénopuedensimplementehablarenEspañol')
  })

  it('answers null for a label that is not Punycode, and for a host without one', () => {
    expect(punycodeDecode('a b')).toBeNull()
    expect(punycodeDecode('99999999999')).toBeNull()
    expect(hostToUnicode('example.com')).toBeNull()
    expect(hostToUnicode('xn--99999999999.example')).toBeNull()
  })
})

describe('exampleUrl', () => {
  it('shows every part, with a link to go on to among the parameters', () => {
    const url = read(exampleUrl())
    expect(url).toMatchObject({ hostUnicode: 'bücher.example', port: '8443', path: '/search/new%20titles', fragment: 'results', mixed: [] })
    expect(url.params.map((p) => p.name)).toEqual(['q', 'utm_source', 'utm_campaign', 'next'])
    expect(url.params[3]).toMatchObject({ value: 'https://shop.example/account?token=4f9c2a71', isUrl: true })
    expect(buildUrl({ scheme: 'https', host: 'example.com' })).toBe('https://example.com/')
  })
})
