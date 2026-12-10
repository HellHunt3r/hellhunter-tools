import { describe, expect, it } from 'vitest'
import { formatJson, positionAt } from './json'

const pretty = (text: string, indent: string | null = '  ') => {
  const result = formatJson(text, indent)
  if (!result.ok) throw new Error(`${result.line}:${result.column} ${result.message}`)
  return result.output
}
const failure = (text: string) => {
  const result = formatJson(text, '  ')
  if (result.ok) throw new Error(`accepted: ${text}`)
  return result
}

const VALID = [
  '{}',
  '[]',
  '[[]]',
  '{"a":{}}',
  'null',
  'true',
  'false',
  '0',
  '"text"',
  '  [1 , 2,\n3]\t',
  '{"a":1,"b":[true,false,null],"c":{"d":"e"}}',
  '[{"a":[{"b":[]}]}]',
  '"\\" \\\\ \\/ \\b \\f \\n \\r \\t \\u00e9 \\uD83D\\uDE00"',
  '"é 😀  "',
  '[1.5, -2.25e10, 3E-2, 0.1, 1e+3]',
  '{"":""}',
]

const INVALID = [
  '',
  '   ',
  '{',
  '[',
  '[1,]',
  '{"a":1,}',
  '{a:1}',
  "{'a':1}",
  '{"a" 1}',
  '{"a":}',
  '[1 2]',
  '[1,,2]',
  '01',
  '-',
  '1.',
  '.5',
  '1e',
  '+1',
  '0x10',
  'NaN',
  'Infinity',
  'undefined',
  'tru',
  'nulll',
  '"open',
  '"tab\there"',
  '"line\nbreak"',
  '"\\x41"',
  '"\\u12g4"',
  '[1] 2',
  '{} {}',
  '[}',
  '{]',
  '{"a":1]',
  '// comment\n1',
  '[1] // comment',
]

describe('formatJson', () => {
  it('gives what JSON.stringify gives for valid JSON', () => {
    for (const text of VALID) {
      expect(JSON.parse(pretty(text)), text).toEqual(JSON.parse(text))
      // JSON.stringify writes escapes and exponents its own way; the formatter keeps them.
      if (/\\|\d[eE]/.test(text)) continue
      expect(pretty(text), text).toBe(JSON.stringify(JSON.parse(text), null, 2))
      expect(pretty(text, '\t'), text).toBe(JSON.stringify(JSON.parse(text), null, '\t'))
      expect(pretty(text, null), text).toBe(JSON.stringify(JSON.parse(text)))
    }
  })

  it('refuses exactly what JSON.parse refuses', () => {
    for (const text of INVALID) {
      expect(() => JSON.parse(text), text).toThrow()
      expect(formatJson(text, '  ').ok, text).toBe(false)
    }
  })

  it('keeps numbers as they are written', () => {
    expect(pretty('[12345678901234567890, 1.0, 1.10, 1E5, -0, 0.1000000000000000055511151231257827]', null)).toBe(
      '[12345678901234567890,1.0,1.10,1E5,-0,0.1000000000000000055511151231257827]',
    )
  })

  it('keeps strings and escapes as they are written', () => {
    expect(pretty('["\\u00e9", "é", "\\/"]', null)).toBe('["\\u00e9","é","\\/"]')
  })

  it('keeps a key that appears twice', () => {
    expect(pretty('{"a":1,"a":2}', null)).toBe('{"a":1,"a":2}')
  })

  it('skips a byte order mark', () => {
    expect(pretty('﻿{"a":1}', null)).toBe('{"a":1}')
  })

  it('formatting twice changes nothing more', () => {
    for (const text of VALID) {
      expect(pretty(pretty(text))).toBe(pretty(text))
      expect(pretty(pretty(text, null))).toBe(pretty(text))
    }
  })

  it('reads deep nesting without running out of stack', () => {
    const depth = 100_000
    expect(pretty('['.repeat(depth) + ']'.repeat(depth), null)).toHaveLength(depth * 2)
  })

  it('says where the error is', () => {
    expect(failure('{\n  "a": 1,\n  "b": tru\n}')).toMatchObject({ line: 3, column: 8 })
    expect(failure('{"a":1,}')).toMatchObject({ line: 1, column: 8, message: expect.stringContaining('trailing comma') })
    expect(failure('[1,]')).toMatchObject({ line: 1, column: 4, message: expect.stringContaining('trailing comma') })
    expect(failure('[1\n2]')).toMatchObject({ line: 2, column: 1, message: expect.stringContaining('“,” or “]”') })
    expect(failure("{'a':1}")).toMatchObject({ line: 1, column: 2, message: expect.stringContaining('key in double quotes') })
    expect(failure("['a']")).toMatchObject({ message: expect.stringContaining('double quotes') })
    expect(failure('{"a" 1}')).toMatchObject({ column: 6, message: expect.stringContaining('“:”') })
    expect(failure('[1] 2')).toMatchObject({ column: 5, message: expect.stringContaining('complete') })
    expect(failure('01')).toMatchObject({ column: 1, message: expect.stringContaining('zero') })
    expect(failure('"a\nb"')).toMatchObject({ line: 1, column: 3, message: expect.stringContaining('line break') })
    expect(failure('"open')).toMatchObject({ line: 1, column: 1, message: expect.stringContaining('closing') })
    expect(failure('{"a":[1,2')).toMatchObject({ message: expect.stringContaining('“]}” is missing') })
    expect(failure('')).toMatchObject({ line: 1, column: 1, message: 'There is nothing to read.' })
    expect(failure('{]')).toMatchObject({ column: 2 })
    expect(failure('[1}')).toMatchObject({ column: 3, message: expect.stringContaining('close the list') })
  })

  it('counts lines with Windows line ends too', () => {
    expect(failure('[\r\n1,\r\n x]')).toMatchObject({ line: 3, column: 2 })
  })
})

describe('positionAt', () => {
  it('counts lines and columns from 1', () => {
    expect(positionAt('ab\ncd', 0)).toEqual({ line: 1, column: 1 })
    expect(positionAt('ab\ncd', 2)).toEqual({ line: 1, column: 3 })
    expect(positionAt('ab\ncd', 3)).toEqual({ line: 2, column: 1 })
    expect(positionAt('ab\ncd', 5)).toEqual({ line: 2, column: 3 })
  })
})
