import { describe, expect, it } from 'vitest'
import {
  base64ToBytes,
  bytesToBase64,
  bytesToHex,
  decodeText,
  encodeText,
  FORMATS,
  hexToBytes,
  urlDecode,
  utf8Decode,
  type Result,
} from './encoding'

const value = <T>(result: Result<T>): T => {
  if (!result.ok) throw new Error(result.error)
  return result.value
}
/** The browser's own Base64, as the reference. */
const reference = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes))
const error = (result: Result<unknown>): string => (result.ok ? 'no error' : result.error)

const TEXTS = ['', 'a', 'ab', 'abc', 'Grüße aus Köln', '日本語のテキスト', 'family 👨‍👩‍👧 and flag 🇩🇪', 'a+b/c?d=e&f g', 'line\nbreak\ttab']

describe('round trips', () => {
  for (const { format } of FORMATS) {
    it(`gives the text back through ${format}`, () => {
      for (const text of TEXTS) expect(value(decodeText(format, value(encodeText(format, text))))).toBe(text)
    })
  }
})

describe('Base64', () => {
  it('matches the reference for every length and random bytes', () => {
    for (let length = 0; length < 70; length++) {
      const bytes = crypto.getRandomValues(new Uint8Array(length))
      expect(bytesToBase64(bytes)).toBe(reference(bytes))
      expect(bytesToBase64(bytes, { urlSafe: true })).toBe(reference(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, ''))
      expect(value(base64ToBytes(bytesToBase64(bytes)))).toEqual(bytes)
      expect(value(base64ToBytes(bytesToBase64(bytes, { urlSafe: true })))).toEqual(bytes)
    }
  })

  it('encodes non-ASCII text as UTF-8', () => {
    expect(value(encodeText('base64', 'Grüße'))).toBe('R3LDvMOfZQ==')
    expect(value(encodeText('base64url', '??>>'))).toBe('Pz8-Pg')
    expect(value(encodeText('base64', '??>>'))).toBe('Pz8+Pg==')
  })

  it('decodes either alphabet, without padding, with line breaks', () => {
    expect(value(decodeText('base64', 'Pz8-Pg'))).toBe('??>>')
    expect(value(decodeText('base64url', 'Pz8+Pg=='))).toBe('??>>')
    expect(value(decodeText('base64', 'R3LD\nvMOf ZQ'))).toBe('Grüße')
  })

  it('names the wrong character and where it is', () => {
    expect(error(decodeText('base64', 'R3LD*MOf'))).toBe('This is not valid Base64: unexpected character “*” at position 5.')
    expect(error(decodeText('base64', 'QQ==QQ'))).toContain('comes after the padding')
    expect(error(decodeText('base64', 'QUJDR'))).toContain('the length is not possible')
  })

  it('says when the bytes are not text', () => {
    expect(error(decodeText('base64', '//79'))).toBe('The decoded bytes are not text (not valid UTF-8).')
  })
})

describe('hex', () => {
  it('writes two lower-case digits per byte', () => {
    expect(bytesToHex(new Uint8Array([0, 1, 15, 16, 255]))).toBe('00010f10ff')
    expect(value(encodeText('hex', 'é'))).toBe('c3a9')
  })

  it('reads upper case, 0x, spaces and colons', () => {
    for (const text of ['c3a9', 'C3A9', '0xC3A9', 'c3 a9', 'c3:a9', ' c3\na9 ']) expect(value(decodeText('hex', text))).toBe('é')
    expect(value(hexToBytes(''))).toEqual(new Uint8Array(0))
  })

  it('explains what is wrong', () => {
    expect(error(hexToBytes('c3g9'))).toBe('This is not valid hex: unexpected character “g” at position 3.')
    expect(error(hexToBytes('c3a'))).toContain('even number of digits')
    expect(error(decodeText('hex', 'ff'))).toContain('not valid UTF-8')
  })
})

describe('URL encoding', () => {
  it('encodes everything that has a meaning in an address', () => {
    expect(value(encodeText('url', 'a b&c=d/é?'))).toBe('a%20b%26c%3Dd%2F%C3%A9%3F')
  })

  it('explains a broken % and bytes that are not text', () => {
    expect(error(urlDecode('100%'))).toBe('This is not valid URL encoding: the % at position 4 is not followed by two hex digits.')
    expect(error(urlDecode('%zz'))).toContain('position 1')
    expect(error(urlDecode('%ff'))).toContain('not valid UTF-8')
  })

  it('refuses half a character instead of throwing', () => {
    for (const { format } of FORMATS) expect(error(encodeText(format, 'a\ud83d'))).toContain('half of a character')
  })
})

describe('utf8Decode', () => {
  it('keeps a byte order mark instead of dropping it silently', () => {
    expect(value(utf8Decode(new Uint8Array([0xef, 0xbb, 0xbf, 0x61])))).toBe('﻿a')
  })
})
