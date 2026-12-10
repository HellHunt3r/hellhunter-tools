import { describe, expect, it } from 'vitest'
import wordListText from './eff-large-wordlist.txt?raw'
import {
  CHARACTER_SETS,
  generatePassphrase,
  generatePassword,
  LOOKALIKES,
  MAX_LENGTH,
  MIN_LENGTH,
  parseWordList,
  passphraseBits,
  passwordBits,
  SET_NAMES,
  strength,
  type PassphraseOptions,
  type PasswordOptions,
} from './password'

const all: PasswordOptions = { length: 20, sets: [...SET_NAMES], noLookalikes: false }
const phrase: PassphraseOptions = { words: 6, separator: 'hyphen', capitals: false, digit: false }

describe('the character sets', () => {
  it('do not overlap, so no character is more likely than another', () => {
    const chars = Object.values(CHARACTER_SETS).join('')
    expect(new Set(chars).size).toBe(chars.length)
  })
})

describe('generatePassword', () => {
  it('has the length asked for, kept between the limits', () => {
    expect(generatePassword(all)).toHaveLength(20)
    expect(generatePassword({ ...all, length: 1 })).toHaveLength(MIN_LENGTH)
    expect(generatePassword({ ...all, length: 1e6 })).toHaveLength(MAX_LENGTH)
  })

  it('has a character of every chosen set, even at the shortest length', () => {
    for (let i = 0; i < 200; i++) {
      const password = generatePassword({ ...all, length: MIN_LENGTH })
      for (const name of SET_NAMES) {
        expect([...password].some((c) => CHARACTER_SETS[name].includes(c))).toBe(true)
      }
    }
  })

  it('uses the chosen sets only', () => {
    expect(generatePassword({ ...all, sets: ['digits'] })).toMatch(/^[0-9]{20}$/)
    expect(generatePassword({ ...all, sets: ['lower', 'upper'], length: 64 })).toMatch(/^[a-zA-Z]{64}$/)
  })

  it('leaves out the lookalikes when asked', () => {
    const password = generatePassword({ ...all, length: MAX_LENGTH, noLookalikes: true })
    for (const c of LOOKALIKES) expect(password).not.toContain(c)
  })

  it('is empty without a set', () => {
    expect(generatePassword({ ...all, sets: [] })).toBe('')
  })

  it('does not repeat', () => {
    expect(new Set(Array.from({ length: 200 }, () => generatePassword(all))).size).toBe(200)
  })
})

describe('passwordBits', () => {
  it('is length times log2 of the pool for a single set', () => {
    expect(passwordBits({ length: 10, sets: ['digits'], noLookalikes: false })).toBeCloseTo(10 * Math.log2(10), 9)
    expect(passwordBits({ length: 128, sets: ['lower'], noLookalikes: false })).toBeCloseTo(128 * Math.log2(26), 9)
  })

  it('counts only the passwords that have every chosen set', () => {
    // Four characters, lower case and digits: 36^4 in all, minus those of
    // letters only and those of digits only.
    const count = 36 ** 4 - 26 ** 4 - 10 ** 4
    expect(passwordBits({ length: 4, sets: ['lower', 'digits'], noLookalikes: false })).toBeCloseTo(Math.log2(count), 9)
  })

  it('is a little below the simple formula for a long password of all sets', () => {
    const simple = 20 * Math.log2(Object.values(CHARACTER_SETS).join('').length)
    const bits = passwordBits(all)
    expect(bits).toBeLessThan(simple)
    expect(bits).toBeGreaterThan(simple - 1)
  })

  it('goes down without the lookalikes, and is 0 without a set', () => {
    expect(passwordBits({ ...all, noLookalikes: true })).toBeLessThan(passwordBits(all))
    expect(passwordBits({ ...all, sets: [] })).toBe(0)
  })
})

describe('the word list', () => {
  const list = parseWordList(wordListText)

  it('has 7776 different words: five dice per word', () => {
    expect(list).toHaveLength(6 ** 5)
    expect(new Set(list).size).toBe(list.length)
  })

  it('has lower-case words only, a few with a hyphen', () => {
    for (const word of list) expect(word).toMatch(/^[a-z]+(-[a-z]+)*$/)
  })
})

describe('generatePassphrase', () => {
  const list = ['alpha', 'bravo', 'charlie', 'delta']

  it('joins the number of words asked for', () => {
    const words = generatePassphrase(list, { ...phrase, separator: 'space' }).split(' ')
    expect(words).toHaveLength(6)
    for (const word of words) expect(list).toContain(word)
  })

  it('applies capitals, the separator and the digit', () => {
    expect(generatePassphrase(list, { words: 3, separator: 'dot', capitals: true, digit: true })).toMatch(
      /^([A-Z][a-z]+\.){2}[A-Z][a-z]+[0-9]$/,
    )
    expect(generatePassphrase(['ab'], { ...phrase, words: 3, separator: 'none' })).toBe('ababab')
  })
})

describe('passphraseBits', () => {
  it('is the word count times log2 of the list size, plus the digit', () => {
    expect(passphraseBits(7776, phrase)).toBeCloseTo(77.55, 2)
    expect(passphraseBits(7776, { ...phrase, capitals: true, separator: 'none' })).toBe(passphraseBits(7776, phrase))
    expect(passphraseBits(7776, { ...phrase, digit: true }) - passphraseBits(7776, phrase)).toBeCloseTo(Math.log2(10), 9)
  })
})

describe('strength', () => {
  it('puts the borders at 60 and 90 bits', () => {
    expect([59.9, 60, 89.9, 90].map(strength)).toEqual(['weak', 'fair', 'fair', 'strong'])
  })

  it('calls twelve characters fair, and 15 characters or seven words strong', () => {
    const sets = [...SET_NAMES]
    expect(strength(passwordBits({ length: 12, sets, noLookalikes: false }))).toBe('fair')
    expect(strength(passwordBits({ length: 15, sets, noLookalikes: false }))).toBe('strong')
    expect(strength(passphraseBits(7776, { ...phrase, words: 6 }))).toBe('fair')
    expect(strength(passphraseBits(7776, { ...phrase, words: 7 }))).toBe('strong')
  })
})
