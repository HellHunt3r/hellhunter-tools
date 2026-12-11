/** What a text is made of, code point by code point, and what in it cannot
 * be seen: invisible characters, controls that reorder the text (the
 * "Trojan Source" trick) and words that mix alphabets, such as a Cyrillic
 * letter inside a Latin word.
 *
 * No data tables are shipped. The category and the script of a character
 * come from the browser's own Unicode data, through the property escapes of
 * regular expressions; only the few dozen characters that get flagged have
 * their names written here. Character names in general and full look-alike
 * matching (Unicode's "confusables") need large tables and are left out.
 *
 * This file contains no invisible character itself: all are written as
 * numbers. */

import { bytesToHex, utf8Encode } from './encoding.ts'

export type Kind = 'bidi' | 'invisible' | 'space' | 'control' | 'private' | 'unassigned' | 'broken'

/** The kinds, most serious first, with their names for the page. */
export const KINDS: { kind: Kind; one: string; many: string }[] = [
  { kind: 'bidi', one: 'direction control', many: 'direction controls' },
  { kind: 'invisible', one: 'invisible character', many: 'invisible characters' },
  { kind: 'control', one: 'control character', many: 'control characters' },
  { kind: 'broken', one: 'broken character', many: 'broken characters' },
  { kind: 'space', one: 'unusual space', many: 'unusual spaces' },
  { kind: 'private', one: 'private-use character', many: 'private-use characters' },
  { kind: 'unassigned', one: 'unassigned code point', many: 'unassigned code points' },
]

export interface Flag {
  kind: Kind
  /** A few letters to show in place of the character, such as ZWSP. */
  short: string
  /** The character's Unicode name, or a description where it has none here. */
  name: string
  reason: string
}

export interface Char {
  /** Position in the text, counted in characters (code points) from 0. */
  index: number
  /** Line of the text, from 1. */
  line: number
  text: string
  code: number
  flag: Flag | null
}

const REORDER =
  'Changes the direction of the text around it, so that what is shown can be in another order than what is stored. Used to disguise file names and source code (“Trojan Source”).'
const MARK = 'An invisible mark that affects the direction of the text next to it. Normal in Arabic or Hebrew text, out of place elsewhere.'
const HIDDEN = 'Takes no room and shows nothing, but is part of the text: a search, a comparison or a program sees it.'
const BLANK = 'Looks like a space or like nothing, but is a letter to a program, so it passes checks for empty input.'

/** The characters that are flagged by number: short label, name, reason. */
const NAMED: Record<number, [Kind, string, string, string]> = {
  0x202a: ['bidi', 'LRE', 'LEFT-TO-RIGHT EMBEDDING', REORDER],
  0x202b: ['bidi', 'RLE', 'RIGHT-TO-LEFT EMBEDDING', REORDER],
  0x202c: ['bidi', 'PDF', 'POP DIRECTIONAL FORMATTING', REORDER],
  0x202d: ['bidi', 'LRO', 'LEFT-TO-RIGHT OVERRIDE', REORDER],
  0x202e: ['bidi', 'RLO', 'RIGHT-TO-LEFT OVERRIDE', REORDER],
  0x2066: ['bidi', 'LRI', 'LEFT-TO-RIGHT ISOLATE', REORDER],
  0x2067: ['bidi', 'RLI', 'RIGHT-TO-LEFT ISOLATE', REORDER],
  0x2068: ['bidi', 'FSI', 'FIRST STRONG ISOLATE', REORDER],
  0x2069: ['bidi', 'PDI', 'POP DIRECTIONAL ISOLATE', REORDER],
  0x200e: ['bidi', 'LRM', 'LEFT-TO-RIGHT MARK', MARK],
  0x200f: ['bidi', 'RLM', 'RIGHT-TO-LEFT MARK', MARK],
  0x061c: ['bidi', 'ALM', 'ARABIC LETTER MARK', MARK],
  0x200b: ['invisible', 'ZWSP', 'ZERO WIDTH SPACE', HIDDEN],
  0x200c: ['invisible', 'ZWNJ', 'ZERO WIDTH NON-JOINER', `${HIDDEN} Normal in Persian and in Indian scripts, out of place elsewhere.`],
  0x200d: ['invisible', 'ZWJ', 'ZERO WIDTH JOINER', `${HIDDEN} Normal inside an emoji and in Indian scripts, out of place elsewhere.`],
  0x2060: ['invisible', 'WJ', 'WORD JOINER', HIDDEN],
  0xfeff: ['invisible', 'BOM', 'ZERO WIDTH NO-BREAK SPACE (BYTE ORDER MARK)', `${HIDDEN} Some Windows programs write it at the start of a file.`],
  0x00ad: ['invisible', 'SHY', 'SOFT HYPHEN', 'Shows only where a line breaks, so a word with it looks like the word without it and still is a different text.'],
  0x034f: ['invisible', 'CGJ', 'COMBINING GRAPHEME JOINER', HIDDEN],
  0x180e: ['invisible', 'MVS', 'MONGOLIAN VOWEL SEPARATOR', HIDDEN],
  0x2061: ['invisible', 'FA', 'FUNCTION APPLICATION', HIDDEN],
  0x2062: ['invisible', 'IT', 'INVISIBLE TIMES', HIDDEN],
  0x2063: ['invisible', 'IS', 'INVISIBLE SEPARATOR', HIDDEN],
  0x2064: ['invisible', 'IP', 'INVISIBLE PLUS', HIDDEN],
  0x115f: ['invisible', 'HCF', 'HANGUL CHOSEONG FILLER', BLANK],
  0x1160: ['invisible', 'HJF', 'HANGUL JUNGSEONG FILLER', BLANK],
  0x3164: ['invisible', 'HF', 'HANGUL FILLER', BLANK],
  0xffa0: ['invisible', 'HHF', 'HALFWIDTH HANGUL FILLER', BLANK],
  0x2800: ['invisible', 'BLANK', 'BRAILLE PATTERN BLANK', BLANK],
  0xfff9: ['invisible', 'IAA', 'INTERLINEAR ANNOTATION ANCHOR', HIDDEN],
  0xfffa: ['invisible', 'IAS', 'INTERLINEAR ANNOTATION SEPARATOR', HIDDEN],
  0xfffb: ['invisible', 'IAT', 'INTERLINEAR ANNOTATION TERMINATOR', HIDDEN],
  0xe0001: ['invisible', 'TAG', 'LANGUAGE TAG', HIDDEN],
  0x00a0: ['space', 'NBSP', 'NO-BREAK SPACE', 'Looks like a space but is another character: a program that splits at spaces does not split here.'],
  0x1680: ['space', 'OGSP', 'OGHAM SPACE MARK', 'A space of another script.'],
  0x2000: ['space', 'NQSP', 'EN QUAD', 'A space of a fixed width, not the usual one.'],
  0x2001: ['space', 'MQSP', 'EM QUAD', 'A space of a fixed width, not the usual one.'],
  0x2002: ['space', 'ENSP', 'EN SPACE', 'A space of a fixed width, not the usual one.'],
  0x2003: ['space', 'EMSP', 'EM SPACE', 'A space of a fixed width, not the usual one.'],
  0x2004: ['space', '3MSP', 'THREE-PER-EM SPACE', 'A space of a fixed width, not the usual one.'],
  0x2005: ['space', '4MSP', 'FOUR-PER-EM SPACE', 'A space of a fixed width, not the usual one.'],
  0x2006: ['space', '6MSP', 'SIX-PER-EM SPACE', 'A space of a fixed width, not the usual one.'],
  0x2007: ['space', 'FSP', 'FIGURE SPACE', 'A space as wide as a digit, not the usual one.'],
  0x2008: ['space', 'PSP', 'PUNCTUATION SPACE', 'A narrow space, not the usual one.'],
  0x2009: ['space', 'THSP', 'THIN SPACE', 'A narrow space, not the usual one.'],
  0x200a: ['space', 'HSP', 'HAIR SPACE', 'A very narrow space that is easy to miss.'],
  0x202f: ['space', 'NNBSP', 'NARROW NO-BREAK SPACE', 'A narrow space that does not break, not the usual one.'],
  0x205f: ['space', 'MMSP', 'MEDIUM MATHEMATICAL SPACE', 'A space for formulas, not the usual one.'],
  0x3000: ['space', 'IDSP', 'IDEOGRAPHIC SPACE', 'The wide space of Chinese and Japanese text. Normal there, out of place elsewhere.'],
  0x2028: ['space', 'LS', 'LINE SEPARATOR', 'Starts a new line in some programs and not in others.'],
  0x2029: ['space', 'PS', 'PARAGRAPH SEPARATOR', 'Starts a new paragraph in some programs and not in others.'],
  0x0000: ['control', 'NUL', 'NULL', 'Ends the text for some programs, so what follows is hidden from them.'],
  0x0008: ['control', 'BS', 'BACKSPACE', 'In a terminal, moves back and lets the next characters cover what was printed.'],
  0x001b: ['control', 'ESC', 'ESCAPE', 'Starts a command to a terminal: it can colour, move or hide what is printed.'],
  0x007f: ['control', 'DEL', 'DELETE', 'A control character with no place in a text.'],
  0x0085: ['control', 'NEL', 'NEXT LINE', 'Starts a new line in some programs and not in others.'],
}

const CONTROL_NAMES = [
  'NUL', 'SOH', 'STX', 'ETX', 'EOT', 'ENQ', 'ACK', 'BEL', 'BS', 'HT', 'LF', 'VT', 'FF', 'CR', 'SO', 'SI',
  'DLE', 'DC1', 'DC2', 'DC3', 'DC4', 'NAK', 'SYN', 'ETB', 'CAN', 'EM', 'SUB', 'ESC', 'FS', 'GS', 'RS', 'US',
]

/** U+0041, with at least four digits. */
export function codePoint(code: number): string {
  return `U+${code.toString(16).toUpperCase().padStart(4, '0')}`
}

/** The bytes of a character in UTF-8, as hex: "e2 80 8b". Empty for half of
 * a surrogate pair, which has no UTF-8 form. */
export function utf8Hex(text: string): string {
  if (isLoneSurrogate(text.codePointAt(0)!)) return ''
  return (bytesToHex(utf8Encode(text)).match(/../g) ?? []).join(' ')
}

const isLoneSurrogate = (code: number) => code >= 0xd800 && code <= 0xdfff

/** General categories in words, by their two-letter names. */
const CATEGORIES: [RegExp, string][] = [
  [/\p{Lu}/u, 'Letter, upper case'],
  [/\p{Ll}/u, 'Letter, lower case'],
  [/\p{Lt}/u, 'Letter, title case'],
  [/\p{Lm}/u, 'Letter, modifier'],
  [/\p{Lo}/u, 'Letter'],
  [/\p{Mn}/u, 'Mark, combining'],
  [/\p{Mc}/u, 'Mark, combining'],
  [/\p{Me}/u, 'Mark, enclosing'],
  [/\p{Nd}/u, 'Digit'],
  [/\p{Nl}/u, 'Number, letter'],
  [/\p{No}/u, 'Number'],
  [/\p{Zs}/u, 'Space'],
  [/\p{Zl}/u, 'Line separator'],
  [/\p{Zp}/u, 'Paragraph separator'],
  [/\p{Sm}/u, 'Symbol, maths'],
  [/\p{Sc}/u, 'Symbol, currency'],
  [/\p{Sk}/u, 'Symbol, modifier'],
  [/\p{So}/u, 'Symbol'],
  [/\p{P}/u, 'Punctuation'],
  [/\p{Cc}/u, 'Control'],
  [/\p{Cf}/u, 'Format'],
  [/\p{Co}/u, 'Private use'],
  [/\p{Cs}/u, 'Surrogate'],
  [/\p{Cn}/u, 'Unassigned'],
]

/** The scripts told apart, all of them in Unicode for a long time, so that
 * every browser knows them. Anything else is "Other". */
const SCRIPT_NAMES = [
  'Latin', 'Cyrillic', 'Greek', 'Armenian', 'Hebrew', 'Arabic', 'Syriac', 'Thaana', 'Devanagari', 'Bengali',
  'Gurmukhi', 'Gujarati', 'Oriya', 'Tamil', 'Telugu', 'Kannada', 'Malayalam', 'Sinhala', 'Thai', 'Lao', 'Tibetan',
  'Myanmar', 'Georgian', 'Hangul', 'Ethiopic', 'Cherokee', 'Canadian_Aboriginal', 'Mongolian', 'Khmer', 'Hiragana',
  'Katakana', 'Bopomofo', 'Han', 'Coptic', 'Glagolitic', 'Tifinagh', 'Nko', 'Vai', 'Lisu', 'Deseret', 'Gothic',
  'Old_Italic', 'Runic', 'Ogham', 'Braille', 'Common', 'Inherited',
]
const SCRIPTS: [RegExp, string][] = SCRIPT_NAMES.map((name) => [new RegExp(`\\p{Script=${name}}`, 'u'), name.replace(/_/g, ' ')])

export interface Kindred {
  category: string
  /** "Latin", "Cyrillic" …; "Common" for digits, punctuation and symbols
   * that every script uses, "Inherited" for marks that take the script of
   * their letter, "Other" for a script not told apart here. */
  script: string
  letter: boolean
  /** A letter, mark or digit: what words are made of. */
  word: boolean
}

const known = new Map<number, Kindred>()

/** Category and script of a code point. */
export function describe(code: number): Kindred {
  let found = known.get(code)
  if (found) return found
  if (isLoneSurrogate(code)) found = { category: 'Surrogate', script: 'Other', letter: false, word: false }
  else {
    const text = String.fromCodePoint(code)
    const category = CATEGORIES.find(([test]) => test.test(text))?.[1] ?? 'Unassigned'
    const script = SCRIPTS.find(([test]) => test.test(text))?.[1] ?? 'Other'
    found = { category, script, letter: /\p{L}/u.test(text), word: /[\p{L}\p{M}\p{N}]/u.test(text) }
  }
  if (known.size < 50_000) known.set(code, found)
  return found
}

const PICTURE = /\p{Extended_Pictographic}/u
const IGNORABLE = /\p{Default_Ignorable_Code_Point}/u
const SKIN = (code: number) => code >= 0x1f3fb && code <= 0x1f3ff
const TAG = (code: number) => code >= 0xe0020 && code <= 0xe007f
const SELECTOR = (code: number) => (code >= 0xfe00 && code <= 0xfe0f) || (code >= 0xe0100 && code <= 0xe01ef)
/** Scripts in which the zero-width joiner and non-joiner are part of spelling. */
const JOINING = new Set([
  'Arabic', 'Syriac', 'Mongolian', 'Nko', 'Devanagari', 'Bengali', 'Gurmukhi', 'Gujarati', 'Oriya', 'Tamil', 'Telugu',
  'Kannada', 'Malayalam', 'Sinhala', 'Khmer', 'Myanmar', 'Tibetan', 'Thai', 'Lao',
])

const flagOf = (kind: Kind, short: string, name: string, reason: string): Flag => ({ kind, short, name, reason })

/** What is wrong with the code point at `i`, if anything. Some invisible
 * characters are part of ordinary writing and are flagged only where they
 * do not belong: a joiner inside an emoji or in an Indian script, a
 * variation selector right after the character it changes, the tags that
 * spell a flag. */
function flagAt(codes: number[], i: number): Flag | null {
  const code = codes[i]
  const before = i > 0 ? codes[i - 1] : -1
  if (code < 0x80) {
    if (code >= 0x20 && code !== 0x7f) return null
    if (code === 0x09 || code === 0x0a || code === 0x0d) return null
  }
  if (isLoneSurrogate(code)) {
    return flagOf('broken', 'HALF', 'Half of a surrogate pair', 'Half of a character that takes two units in UTF-16. The other half is missing, so this is not valid text and cannot be written as UTF-8.')
  }

  if (code === 0x200d || code === 0x200c) {
    // Inside an emoji: person + joiner + laptop.
    let j = i - 1
    while (j >= 0 && (codes[j] === 0xfe0f || SKIN(codes[j]) || TAG(codes[j]))) j--
    const after = i + 1 < codes.length ? codes[i + 1] : -1
    const picture = (c: number) => c >= 0 && !isLoneSurrogate(c) && PICTURE.test(String.fromCodePoint(c))
    if (code === 0x200d && j >= 0 && picture(codes[j]) && picture(after)) return null
    if (before >= 0 && !isLoneSurrogate(before)) {
      const kin = describe(before)
      if (kin.word && JOINING.has(kin.script)) return null
      // A mark takes its script from the letter before it.
      if (kin.script === 'Inherited' && i > 1 && JOINING.has(describe(codes[i - 2]).script)) return null
    }
  }

  if (SELECTOR(code)) {
    const base = before >= 0 && !isLoneSurrogate(before) && !SELECTOR(before) && /[\p{L}\p{N}\p{S}\p{P}]/u.test(String.fromCodePoint(before))
    if (base) return null
    return flagOf('invisible', 'VS', 'VARIATION SELECTOR', `${HIDDEN} It belongs right after the character whose look it changes, and here it follows none. Rows of them can carry hidden data.`)
  }

  if (TAG(code)) {
    // England's flag: black flag, the tags "gbeng", cancel tag.
    let start = i
    while (start > 0 && TAG(codes[start - 1])) start--
    let end = i
    while (end + 1 < codes.length && TAG(codes[end + 1])) end++
    if (start > 0 && codes[start - 1] === 0x1f3f4 && codes[end] === 0xe007f) return null
    const letter = code === 0xe007f ? 'cancel' : `“${String.fromCharCode(code - 0xe0000)}”`
    return flagOf('invisible', 'TAG', `TAG ${code === 0xe007f ? 'CANCEL' : String.fromCharCode(code - 0xe0000).toUpperCase()}`, `An invisible copy of ${letter}. Tags can spell out a whole hidden text, which a program or an AI model reads and a person does not see.`)
  }

  const named = NAMED[code]
  if (named) return flagOf(...named)

  const text = String.fromCodePoint(code)
  if (/\p{Cc}/u.test(text)) {
    const short = code < 0x20 ? CONTROL_NAMES[code] : 'C1'
    return flagOf('control', short, `Control character ${short}`, 'A control character with no place in a text. A terminal or a program may act on it.')
  }
  if (IGNORABLE.test(text)) return flagOf('invisible', 'FMT', 'Format character', HIDDEN)
  if (/\p{Zs}/u.test(text)) return flagOf('space', 'SP', 'Space character', 'A space, but not the usual one.')
  if (/\p{Co}/u.test(text)) {
    return flagOf('private', 'PUA', 'Private-use character', 'Has no agreed meaning: what it shows depends on the font, and it may show nothing.')
  }
  if (/\p{Cn}/u.test(text)) {
    return flagOf('unassigned', 'N/A', 'Unassigned code point', 'Not a character in the Unicode version this browser knows.')
  }
  return null
}

/** A word whose letters come from more than one script. */
export interface MixedWord {
  /** Position of its first and last character, as in Char.index. */
  from: number
  to: number
  line: number
  text: string
  /** The scripts of its letters, the most frequent first, each with the
   * letters it contributes. */
  scripts: { script: string; letters: string[] }[]
  /** "Latin with 1 Cyrillic letter: а (U+0430)". */
  note: string
}

/** Mixes that ordinary writing has (Unicode Technical Standard 39, "highly
 * restrictive"): Latin with the scripts of Chinese, Japanese and Korean. */
const USUAL = [
  ['Latin', 'Han', 'Hiragana', 'Katakana'],
  ['Latin', 'Han', 'Bopomofo'],
  ['Latin', 'Han', 'Hangul'],
]

function mixedWord(chars: Char[], from: number, to: number): MixedWord | null {
  const found = new Map<string, string[]>()
  for (let i = from; i <= to; i++) {
    const kin = describe(chars[i].code)
    if (!kin.letter || kin.script === 'Common' || kin.script === 'Inherited') continue
    const letters = found.get(kin.script)
    if (letters) letters.push(chars[i].text)
    else found.set(kin.script, [chars[i].text])
  }
  if (found.size < 2) return null
  if (USUAL.some((set) => [...found.keys()].every((script) => set.includes(script)))) return null
  const scripts = [...found].map(([script, letters]) => ({ script, letters })).sort((a, b) => b.letters.length - a.letters.length)
  const rest = scripts.slice(1).map(({ script, letters }) => {
    const unique = [...new Set(letters)]
    const listed = unique.slice(0, 5).map((letter) => `${letter} (${codePoint(letter.codePointAt(0)!)})`)
    return `${letters.length} ${script} letter${letters.length === 1 ? '' : 's'}: ${listed.join(', ')}${unique.length > 5 ? ' …' : ''}`
  })
  return {
    from,
    to,
    line: chars[from].line,
    text: chars
      .slice(from, to + 1)
      .map((c) => c.text)
      .join(''),
    scripts,
    note: `${scripts[0].script} with ${rest.join(' and ')}`,
  }
}

export interface Inspection {
  chars: Char[]
  flagged: number
  /** How many characters of each kind are flagged; kinds without any are left out. */
  counts: Partial<Record<Kind, number>>
  mixed: MixedWord[]
  /** True when the text is longer than what is looked at. */
  cut: boolean
}

/** A longer text is looked at up to here (in characters). */
export const MOST = 200_000

export function inspect(text: string, most = MOST): Inspection {
  const codes: number[] = []
  let cut = false
  for (let offset = 0; offset < text.length; ) {
    if (codes.length === most) {
      cut = true
      break
    }
    const code = text.codePointAt(offset)!
    codes.push(code)
    offset += code > 0xffff ? 2 : 1
  }

  const out: Inspection = { chars: [], flagged: 0, counts: {}, mixed: [], cut }
  let line = 1
  let wordFrom = -1
  const closeWord = (to: number) => {
    if (wordFrom < 0) return
    const mixed = mixedWord(out.chars, wordFrom, to)
    if (mixed) out.mixed.push(mixed)
    wordFrom = -1
  }
  codes.forEach((code, index) => {
    const flag = flagAt(codes, index)
    out.chars.push({ index, line, text: isLoneSurrogate(code) ? String.fromCharCode(code) : String.fromCodePoint(code), code, flag })
    if (flag) {
      out.flagged++
      out.counts[flag.kind] = (out.counts[flag.kind] ?? 0) + 1
    }
    if (code === 0x0a) line++
    // An invisible character does not end a word: that is how it hides in one.
    const inWord = !isLoneSurrogate(code) && describe(code).word
    if (inWord && wordFrom < 0) wordFrom = index
    else if (!inWord && !(flag && (flag.kind === 'invisible' || flag.kind === 'bidi'))) closeWord(index - 1)
  })
  closeWord(codes.length - 1)
  return out
}

/** "3 of 41 characters are flagged: 1 direction control, 2 invisible characters." */
export function summarize(found: Inspection): string {
  const total = found.chars.length
  const words = found.mixed.length
  const wordsSaid = words === 0 ? '' : `${words.toLocaleString('en-US')} word${words === 1 ? ' mixes' : 's mix'} alphabets`
  if (found.flagged === 0) {
    return words === 0 ? `Nothing unusual in ${total.toLocaleString('en-US')} character${total === 1 ? '' : 's'}.` : `No hidden characters, but ${wordsSaid}.`
  }
  const kinds = KINDS.filter(({ kind }) => found.counts[kind]).map(({ kind, one, many }) => `${found.counts[kind]!.toLocaleString('en-US')} ${found.counts[kind] === 1 ? one : many}`)
  const head = `${found.flagged.toLocaleString('en-US')} of ${total.toLocaleString('en-US')} character${total === 1 ? '' : 's'} ${found.flagged === 1 ? 'is' : 'are'} flagged: ${kinds.join(', ')}.`
  return words === 0 ? head : `${head} Also, ${wordsSaid}.`
}

/** The text without what cannot be seen: direction controls, invisible and
 * control characters and broken halves are taken out. With `spaces`, an
 * unusual space becomes a normal one and a line or paragraph separator a
 * line break. Characters that are flagged but visible stay. */
export function clean(text: string, options: { spaces: boolean }): { text: string; removed: number; replaced: number } {
  // The whole text, however long: what is copied must not be cut short.
  const { chars } = inspect(text, Infinity)
  let removed = 0
  let replaced = 0
  const out: string[] = []
  for (const char of chars) {
    const kind = char.flag?.kind
    if (kind === 'bidi' || kind === 'invisible' || kind === 'control' || kind === 'broken') removed++
    else if (kind === 'space' && options.spaces) {
      replaced++
      out.push(char.code === 0x2028 || char.code === 0x2029 ? '\n' : ' ')
    } else out.push(char.text)
  }
  return { text: out.join(''), removed, replaced }
}
