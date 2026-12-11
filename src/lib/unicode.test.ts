import { describe as group, expect, it } from 'vitest'
import source from './unicode.ts?raw'
import { clean, codePoint, describe, inspect, summarize, utf8Hex, type Kind } from './unicode'

const cp = (...codes: number[]) => String.fromCodePoint(...codes)
const flags = (text: string) => inspect(text).chars.filter((c) => c.flag).map((c) => `${c.flag!.short}@${c.index}`)
const mixed = (text: string) => inspect(text).mixed.map((word) => word.note)

const ZWSP = cp(0x200b)
const ZWJ = cp(0x200d)
const ZWNJ = cp(0x200c)
const VS16 = cp(0xfe0f)
const RLO = cp(0x202e)
const NBSP = cp(0xa0)
const CYR_A = cp(0x430)

group('the source file', () => {
  it('holds no invisible or non-ASCII control character itself', () => {
    expect(inspect(source, Infinity).flagged).toBe(0)
  })
})

group('codePoint and utf8Hex', () => {
  it('writes code points with at least four digits', () => {
    expect(codePoint(0x41)).toBe('U+0041')
    expect(codePoint(0x200b)).toBe('U+200B')
    expect(codePoint(0x1f600)).toBe('U+1F600')
  })

  it('writes the UTF-8 bytes, one to four', () => {
    expect(utf8Hex('A')).toBe('41')
    expect(utf8Hex(cp(0xe9))).toBe('c3 a9')
    expect(utf8Hex(ZWSP)).toBe('e2 80 8b')
    expect(utf8Hex(cp(0x1f600))).toBe('f0 9f 98 80')
    expect(utf8Hex('\ud83d')).toBe('')
  })
})

group('describe', () => {
  it('names category and script', () => {
    expect(describe(0x41)).toMatchObject({ category: 'Letter, upper case', script: 'Latin', letter: true })
    expect(describe(0x430)).toMatchObject({ category: 'Letter, lower case', script: 'Cyrillic' })
    expect(describe(0x3b1).script).toBe('Greek')
    expect(describe(0x35)).toMatchObject({ category: 'Digit', script: 'Common', letter: false, word: true })
    expect(describe(0x2e)).toMatchObject({ category: 'Punctuation', script: 'Common', word: false })
    expect(describe(0x301)).toMatchObject({ category: 'Mark, combining', script: 'Inherited' })
    expect(describe(0x4e2d)).toMatchObject({ category: 'Letter', script: 'Han' })
    expect(describe(0x1f600)).toMatchObject({ category: 'Symbol', script: 'Common' })
    expect(describe(0x20ac).category).toBe('Symbol, currency')
    expect(describe(0x200b).category).toBe('Format')
    expect(describe(0xe000).category).toBe('Private use')
    expect(describe(0xd800).category).toBe('Surrogate')
  })

  it('has a category and a script for every code point', () => {
    for (let code = 0; code < 0x110000; code += 97) {
      const kin = describe(code)
      expect(kin.category, codePoint(code)).not.toBe('')
      expect(kin.script, codePoint(code)).not.toBe('')
    }
  })
})

group('inspect', () => {
  it('lists every code point with its place', () => {
    const found = inspect(`a${cp(0x1f600)}\nb`)
    expect(found.chars.map((c) => [c.index, c.line, c.code])).toEqual([[0, 1, 0x61], [1, 1, 0x1f600], [2, 1, 0x0a], [3, 2, 0x62]])
    expect(found.chars[1].text).toBe(cp(0x1f600))
    expect(found).toMatchObject({ flagged: 0, cut: false, mixed: [] })
  })

  it('finds nothing in ordinary text', () => {
    const plain = `Hello, world! 123 \t tab\r\nnew line. Caf${cp(0xe9)} na${cp(0xef)}ve, 10 ${cp(0x20ac)} ${cp(0x2014)} ${cp(0x201c)}quoted${cp(0x201d)}`
    expect(flags(plain)).toEqual([])
    expect(flags(`decomposed e${cp(0x301)}`)).toEqual([])
    expect(summarize(inspect('abc'))).toBe('Nothing unusual in 3 characters.')
  })

  it('flags each kind', () => {
    const cases: [string, Kind, string][] = [
      [RLO, 'bidi', 'RLO'],
      [cp(0x2066), 'bidi', 'LRI'],
      [cp(0x200f), 'bidi', 'RLM'],
      [ZWSP, 'invisible', 'ZWSP'],
      [cp(0xfeff), 'invisible', 'BOM'],
      [cp(0xad), 'invisible', 'SHY'],
      [cp(0x2060), 'invisible', 'WJ'],
      [cp(0x3164), 'invisible', 'HF'],
      [cp(0x1d173), 'invisible', 'FMT'],
      [NBSP, 'space', 'NBSP'],
      [cp(0x2009), 'space', 'THSP'],
      [cp(0x3000), 'space', 'IDSP'],
      [cp(0x2028), 'space', 'LS'],
      [cp(0x1b), 'control', 'ESC'],
      [cp(0x00), 'control', 'NUL'],
      [cp(0x07), 'control', 'BEL'],
      [cp(0x9b), 'control', 'C1'],
      [cp(0xe000), 'private', 'PUA'],
      [cp(0x10fffd), 'private', 'PUA'],
      [cp(0xffff), 'unassigned', 'N/A'],
      ['\udc00', 'broken', 'HALF'],
    ]
    for (const [char, kind, short] of cases) {
      const found = inspect(`a${char}b`).chars[1].flag
      expect(found, codePoint(char.codePointAt(0)!)).toMatchObject({ kind, short })
      expect(found!.reason.length).toBeGreaterThan(20)
    }
  })

  it('finds the Trojan Source trick', () => {
    // From the paper: a comment that swallows code, hidden by reordering.
    const line = `access_level = "user${RLO} ${cp(0x2066)}// Check if admin${cp(0x2069)} ${cp(0x2066)}"`
    expect(inspect(line).counts).toEqual({ bidi: 4 })
    expect(inspect(line).chars.find((c) => c.flag)!.flag!.reason).toContain('Trojan Source')
  })

  it('leaves the joiners of emoji alone, and flags them in a word', () => {
    const family = `${cp(0x1f468)}${ZWJ}${cp(0x1f469)}${ZWJ}${cp(0x1f467)}`
    const technologist = `${cp(0x1f9d1)}${cp(0x1f3fd)}${ZWJ}${cp(0x1f4bb)}`
    const heart = `${cp(0x2764)}${VS16}${ZWJ}${cp(0x1f525)}`
    const keycap = `#${VS16}${cp(0x20e3)}`
    const england = cp(0x1f3f4, 0xe0067, 0xe0062, 0xe0065, 0xe006e, 0xe0067, 0xe007f)
    for (const emoji of [family, technologist, heart, keycap, england, `${cp(0x2603)}${VS16}`]) expect(flags(emoji), emoji).toEqual([])
    expect(flags(`pass${ZWJ}word`)).toEqual(['ZWJ@4'])
    expect(flags(`${cp(0x1f468)}${ZWJ}x`)).toEqual(['ZWJ@1'])
    expect(flags(`${ZWJ}${cp(0x1f468)}`)).toEqual(['ZWJ@0'])
  })

  it('leaves the joiners of Persian and Indian writing alone', () => {
    const persian = `${cp(0x645, 0x6cc)}${ZWNJ}${cp(0x62e, 0x648, 0x627, 0x647, 0x645)}`
    const devanagari = `${cp(0x915, 0x94d)}${ZWJ}${cp(0x937)}`
    expect(flags(persian)).toEqual([])
    expect(flags(devanagari)).toEqual([])
    expect(flags(`ab${ZWNJ}cd`)).toEqual(['ZWNJ@2'])
  })

  it('flags variation selectors and tags that belong to nothing', () => {
    expect(flags(`a${VS16}${VS16}`)).toEqual(['VS@2'])
    expect(flags(` ${VS16}`)).toEqual(['VS@1'])
    expect(flags(`a${cp(0xe0100)}${cp(0xe0101)}${cp(0xe0102)}`)).toEqual(['VS@2', 'VS@3'])
    // The word "hi" in tags, with nothing before it.
    const hidden = inspect(`ok${cp(0xe0068, 0xe0069)}`)
    expect(hidden.counts).toEqual({ invisible: 2 })
    expect(hidden.chars[2].flag).toMatchObject({ short: 'TAG', name: 'TAG H' })
    expect(hidden.chars[2].flag!.reason).toContain('“h”')
    // A flag sequence without its end is not a flag.
    expect(inspect(cp(0x1f3f4, 0xe0067, 0xe0062)).flagged).toBe(2)
  })

  it('counts and sums up', () => {
    const found = inspect(`a${ZWSP}b${ZWSP}${RLO}${NBSP}`)
    expect(found.flagged).toBe(4)
    expect(found.counts).toEqual({ invisible: 2, bidi: 1, space: 1 })
    expect(summarize(found)).toBe('4 of 6 characters are flagged: 1 direction control, 2 invisible characters, 1 unusual space.')
    expect(summarize(inspect(ZWSP))).toBe('1 of 1 character is flagged: 1 invisible character.')
  })

  it('stops at the limit and says so', () => {
    const found = inspect(`abc${ZWSP}def`, 4)
    expect(found.chars).toHaveLength(4)
    expect(found.cut).toBe(true)
    expect(inspect('abcd', 4).cut).toBe(false)
  })
})

group('words that mix alphabets', () => {
  it('finds a look-alike letter in a word', () => {
    const found = inspect(`Sign in at p${CYR_A}ypal.com now`)
    expect(found.mixed).toHaveLength(1)
    expect(found.mixed[0]).toMatchObject({ text: `p${CYR_A}ypal`, from: 11, to: 16, line: 1 })
    expect(found.mixed[0].note).toBe(`Latin with 1 Cyrillic letter: ${CYR_A} (U+0430)`)
    expect(summarize(found)).toBe('No hidden characters, but 1 word mixes alphabets.')
  })

  it('names every script and the letters it brings', () => {
    const word = `${cp(0x3b1)}b${CYR_A}c${CYR_A}d${cp(0x440)}`
    expect(mixed(word)).toEqual([`Latin with 3 Cyrillic letters: ${CYR_A} (U+0430), ${cp(0x440)} (U+0440) and 1 Greek letter: ${cp(0x3b1)} (U+03B1)`])
    // Mostly Cyrillic with one Latin letter: the odd one out is the Latin one.
    expect(mixed(`${cp(0x43f, 0x440, 0x438)}a${cp(0x432, 0x435, 0x442)}`)).toEqual(['Cyrillic with 1 Latin letter: a (U+0061)'])
  })

  it('raises no alarm for ordinary words', () => {
    const russian = cp(0x43f, 0x440, 0x438, 0x432, 0x435, 0x442)
    const japanese = `${cp(0x6771, 0x4eac)}${cp(0x30bf, 0x30ef, 0x30fc)}${cp(0x306e)}T${cp(0x30b7, 0x30e3, 0x30c4)}`
    const korean = `${cp(0xd55c, 0xad6d)}${cp(0x8a9e)}`
    for (const text of ['hello world', `caf${cp(0xe9)} na${cp(0xef)}ve`, 'abc123 x86_64 utf-8', russian, `${russian} and English`, japanese, korean, `e${cp(0x301)}t${cp(0xe9)}`]) {
      expect(mixed(text), text).toEqual([])
    }
  })

  it('sees through an invisible character inside the word', () => {
    const found = inspect(`pay${ZWSP}p${CYR_A}l`)
    expect(found.mixed.map((word) => [word.from, word.to])).toEqual([[0, 6]])
    expect(found.flagged).toBe(1)
    expect(summarize(found)).toBe('1 of 7 characters is flagged: 1 invisible character. Also, 1 word mixes alphabets.')
  })

  it('counts each word and its line', () => {
    const found = inspect(`ok\n${CYR_A}b c${CYR_A}\nplain`)
    expect(found.mixed.map((word) => [word.text, word.line])).toEqual([[`${CYR_A}b`, 2], [`c${CYR_A}`, 2]])
    expect(summarize(found)).toBe('No hidden characters, but 2 words mix alphabets.')
  })
})

group('clean', () => {
  it('takes out what cannot be seen and keeps the rest', () => {
    const dirty = `${cp(0xfeff)}user${ZWSP}name${RLO} = ${cp(0x1b)}"x"\ud800\n\tnext`
    expect(clean(dirty, { spaces: false })).toEqual({ text: 'username = "x"\n\tnext', removed: 5, replaced: 0 })
  })

  it('turns unusual spaces into normal ones only when asked', () => {
    const text = `10${NBSP}000${cp(0x2009)}EUR${cp(0x2028)}next`
    expect(clean(text, { spaces: false })).toEqual({ text, removed: 0, replaced: 0 })
    expect(clean(text, { spaces: true })).toEqual({ text: '10 000 EUR\nnext', removed: 0, replaced: 3 })
  })

  it('does not break emoji or Persian', () => {
    const fine = `${cp(0x1f468)}${ZWJ}${cp(0x1f469)} ${cp(0x2764)}${VS16} ${cp(0x645, 0x6cc)}${ZWNJ}${cp(0x62e)} ${cp(0x1f3f4, 0xe0067, 0xe0062, 0xe0065, 0xe006e, 0xe0067, 0xe007f)}`
    expect(clean(`${fine}${ZWSP}`, { spaces: true })).toEqual({ text: fine, removed: 1, replaced: 0 })
  })

  it('leaves nothing flagged that it removes, and is stable', () => {
    const dirty = `a${ZWSP}${ZWJ}${VS16}${VS16}b${cp(0xe0068)}${RLO}c${NBSP}${cp(0xe000)}`
    const once = clean(dirty, { spaces: true }).text
    expect(inspect(once).counts).toEqual({ private: 1 })
    expect(clean(once, { spaces: true })).toEqual({ text: once, removed: 0, replaced: 0 })
  })

  it('cleans the whole of a long text', () => {
    const long = `${'x'.repeat(250_000)}${ZWSP}`
    expect(clean(long, { spaces: false }).removed).toBe(1)
  })
})
