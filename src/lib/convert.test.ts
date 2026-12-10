import { describe, expect, it } from 'vitest'
import { convert, keepsValue, type Converted, type Request } from './convert'

const run = (input: string, options: Partial<Request> = {}): Converted =>
  convert({ input, from: 'auto', to: 'json', indent: 2, ...options })
const good = (input: string, options: Partial<Request> = {}) => {
  const result = run(input, options)
  if (!result.ok) throw new Error(`${result.line}:${result.column} ${result.message}`)
  return result
}
const bad = (input: string, options: Partial<Request> = {}) => {
  const result = run(input, options)
  if (result.ok) throw new Error(`accepted: ${input}`)
  return result
}

describe('JSON to JSON', () => {
  it('formats with two spaces, four spaces or tabs, and minifies', () => {
    expect(good('{"a":[1,2]}').output).toBe('{\n  "a": [\n    1,\n    2\n  ]\n}')
    expect(good('{"a":1}', { indent: 4 }).output).toBe('{\n    "a": 1\n}')
    expect(good('{"a":1}', { indent: 'tab' }).output).toBe('{\n\t"a": 1\n}')
    expect(good('{ "a" : [ 1 , 2 ] }', { to: 'json-min' }).output).toBe('{"a":[1,2]}')
  })

  it('changes no number and has nothing to note', () => {
    expect(good('[12345678901234567890,1.10]', { to: 'json-min' })).toMatchObject({
      output: '[12345678901234567890,1.10]',
      from: 'json',
      notes: [],
    })
  })

  it('says where an error is', () => {
    expect(bad('{\n  "a": 1,\n}')).toMatchObject({ from: 'json', line: 3, column: 1 })
  })
})

describe('JSON to YAML', () => {
  const yaml = (input: string, options: Partial<Request> = {}) => good(input, { to: 'yaml', ...options })

  it('writes blocks, not brackets', () => {
    expect(yaml('{"name":"site","ports":[80,443],"tls":{"on":true,"min":1.2},"none":null}').output).toBe(
      'name: site\nports:\n  - 80\n  - 443\ntls:\n  "on": true\n  min: 1.2\nnone: null\n',
    )
    expect(yaml('{"a":{"b":[1]}}', { indent: 4 }).output).toBe('a:\n    b:\n        - 1\n')
    expect(yaml('{"a":{}, "b":[]}').output).toBe('a: {}\nb: []\n')
  })

  it('uses two spaces when tabs are asked for, as YAML allows no tabs', () => {
    expect(yaml('{"a":{"b":1}}', { indent: 'tab' }).output).toBe('a:\n  b: 1\n')
  })

  it('quotes text that would be read as something else', () => {
    expect(yaml('["123","true","null","no","Yes","~","a: b","# c",""," x","1e3"]').output).toBe(
      '- "123"\n- "true"\n- "null"\n- "no"\n- "Yes"\n- "~"\n- "a: b"\n- "# c"\n- ""\n- " x"\n- "1e3"\n',
    )
  })

  it('keeps the text of strings, escapes included', () => {
    const input = '["line\\none","tab\\tx","\\u00e9 \\uD83D\\uDE00","back\\\\slash \\/ \\"q\\"","long ' + 'word '.repeat(40) + '"]'
    const back = good(yaml(input).output, { from: 'yaml', to: 'json-min' }).output
    expect(JSON.parse(back)).toEqual(JSON.parse(input))
  })

  it('keeps whole numbers of any size and the digits after the point', () => {
    expect(yaml('[12345678901234567890,-9007199254740993,1.10,0,-0.5]')).toMatchObject({
      output: '- 12345678901234567890\n- -9007199254740993\n- 1.10\n- 0\n- -0.5\n',
      notes: [],
    })
  })

  it('names a number it had to round', () => {
    const result = yaml('[0.1000000000000000055511151231257827, 1.5]')
    expect(result.output).toBe('- 0.1\n- 1.5\n')
    expect(result.notes).toEqual([expect.stringContaining('0.1000000000000000055511151231257827')])
  })

  it('refuses a number too large to hold', () => {
    expect(bad('{"a":\n 1e400}', { to: 'yaml' })).toMatchObject({ line: 2, column: 2, message: expect.stringContaining('1e400') })
  })

  it('refuses invalid JSON with the JSON error, not a YAML one', () => {
    expect(bad('{"a":1,}', { to: 'yaml' })).toMatchObject({ from: 'json', column: 8 })
  })

  it('refuses a key that appears twice, which YAML does not allow', () => {
    expect(bad('{"a":1,\n"a":2}', { to: 'yaml' })).toMatchObject({ line: 2, message: expect.stringMatching(/unique/i) })
  })
})

describe('YAML to JSON', () => {
  it('converts maps, lists and the plain values', () => {
    expect(good('name: site\nports:\n  - 80\n  - 443\non: true\nnone: ~\nratio: 1.5\ntext: "1"\n').output).toBe(
      JSON.stringify({ name: 'site', ports: [80, 443], on: true, none: null, ratio: 1.5, text: '1' }, null, 2),
    )
    expect(good('a: {}\nb: []\n', { to: 'json-min' }).output).toBe('{"a":{},"b":[]}')
  })

  it('reads a bare value', () => {
    expect(good('hello')).toMatchObject({ from: 'yaml', output: '"hello"' })
    expect(good('42', { from: 'yaml' }).output).toBe('42')
  })

  it('keeps whole numbers of any size', () => {
    expect(good('big: 12345678901234567890\nhex: 0xFF\n', { to: 'json-min' }).output).toBe('{"big":12345678901234567890,"hex":255}')
  })

  it('reads block text', () => {
    expect(good('text: |\n  one\n  two\n', { to: 'json-min' }).output).toBe('{"text":"one\\ntwo\\n"}')
  })

  it('says that comments are left out', () => {
    expect(good('# top\na: 1 # side\n').notes).toEqual(['Comments were left out: JSON has none.'])
    expect(good('a: 1\n').notes).toEqual([])
  })

  it('writes aliases out and says so', () => {
    const result = good('base: &b\n  x: 1\ncopy: *b\n', { to: 'json-min' })
    expect(result.output).toBe('{"base":{"x":1},"copy":{"x":1}}')
    expect(result.notes).toEqual([expect.stringContaining('aliases')])
  })

  it('writes keys that are not text as text and says so', () => {
    const result = good('1: a\ntrue: b\n~: c\n', { to: 'json-min' })
    expect(result.output).toBe('{"1":"a","true":"b","null":"c"}')
    expect(result.notes).toEqual([expect.stringContaining('key')])
  })

  it('refuses what JSON cannot hold', () => {
    expect(bad('? [1, 2]\n: x\n').message).toMatch(/key is a list or a map/)
    expect(bad('a: .inf\n').message).toMatch(/infinity/)
    expect(bad('a: .nan\n').message).toMatch(/not a number/)
  })

  it('refuses several documents and points at the second', () => {
    expect(bad('a: 1\n---\nb: 2\n')).toMatchObject({ line: 2, message: expect.stringContaining('2 YAML documents') })
  })

  it('refuses a billion laughs', () => {
    const lines = ['a0: &a0 [x, x, x, x, x, x, x, x, x, x]']
    for (let i = 1; i < 9; i++) lines.push(`a${i}: &a${i} [${Array(10).fill(`*a${i - 1}`).join(', ')}]`)
    expect(bad(lines.join('\n')).message).toMatch(/aliases/)
  })

  it('says where an error is, in plain words without a copy of the line', () => {
    const result = bad('a: 1\nb:\n  - x\n - y\n')
    expect(result).toMatchObject({ from: 'yaml', line: 4 })
    expect(result.message).not.toMatch(/at line|\n/)
    expect(bad('a: [1, 2\nb: 3\n')).toMatchObject({ from: 'yaml' })
    expect(bad('a: 1\na: 2\n')).toMatchObject({ line: 2, message: expect.stringMatching(/unique/i) })
    expect(bad('a: "open\n').line).toBeDefined()
    expect(bad('a:\tb: c: d\n').line).toBeDefined()
  })
})

describe('YAML to YAML', () => {
  const yaml = (input: string, options: Partial<Request> = {}) => good(input, { from: 'yaml', to: 'yaml', ...options })

  it('tidies the layout and keeps comments, anchors and quotes', () => {
    expect(yaml('# top\na:   1   # side\nlist:\n    - x\n    -   "y"\nbase: &b {k: v}\ncopy: *b\n').output).toBe(
      '# top\na: 1 # side\nlist:\n  - x\n  - "y"\nbase: &b { k: v }\ncopy: *b\n',
    )
  })

  it('keeps several documents', () => {
    expect(yaml('a: 1\n---\nb:   2\n').output).toBe('a: 1\n---\nb: 2\n')
  })

  it('keeps large whole numbers and does not fold long lines', () => {
    const long = 'word '.repeat(60).trim()
    expect(yaml(`n: 12345678901234567890\nt: ${long}\n`).output).toBe(`n: 12345678901234567890\nt: ${long}\n`)
  })

  it('formatting twice changes nothing more', () => {
    const once = yaml('a:\n    - 1\n    - {b: 2}\nc: |\n    text\n').output
    expect(yaml(once).output).toBe(once)
  })
})

describe('telling JSON from YAML', () => {
  it('reads JSON as JSON and the rest as YAML', () => {
    expect(good(' {"a":1}').from).toBe('json')
    expect(good('[1]').from).toBe('json')
    expect(good('a: 1').from).toBe('yaml')
    expect(good('- 1').from).toBe('yaml')
  })

  it('takes text that opens with a bracket for JSON, also when it has an error', () => {
    expect(bad('{"a": 1,\n "b": }')).toMatchObject({ from: 'json', line: 2, column: 7 })
    // Valid YAML, but a trailing comma in what is meant as JSON must be reported.
    expect(bad('{"a":1,}')).toMatchObject({ from: 'json', column: 8 })
    expect(bad('{a: 1}').from).toBe('json')
  })

  it('reads a lone JSON value as JSON', () => {
    expect(good('"text"').from).toBe('json')
    expect(good('12').from).toBe('json')
    expect(good('"key": value').from).toBe('yaml')
  })

  it('reads YAML written with brackets when YAML is chosen', () => {
    expect(good('{a: 1, b: [x, y]}', { from: 'yaml', to: 'json-min' }).output).toBe('{"a":1,"b":["x","y"]}')
  })

  it('does what it is told when a format is chosen', () => {
    expect(bad('a: 1', { from: 'json' }).from).toBe('json')
    expect(good('{"a":1}', { from: 'yaml', to: 'json-min' })).toMatchObject({ from: 'yaml', output: '{"a":1}' })
  })
})

describe('keepsValue', () => {
  it('compares the written number with the value read', () => {
    expect(keepsValue('1.50', 1.5)).toBe(true)
    expect(keepsValue('15e-1', 1.5)).toBe(true)
    expect(keepsValue('+1.5', 1.5)).toBe(true)
    expect(keepsValue('0.0', 0)).toBe(true)
    expect(keepsValue('1e21', 1e21)).toBe(true)
    expect(keepsValue('1E-7', 1e-7)).toBe(true)
    expect(keepsValue('.5', 0.5)).toBe(true)
    expect(keepsValue('0.1000000000000000055511151231257827', 0.1)).toBe(false)
    expect(keepsValue('9007199254740993.0', 9007199254740992)).toBe(false)
    expect(keepsValue('.inf', Infinity)).toBe(true)
  })
})
