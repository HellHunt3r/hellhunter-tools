/** Passwords and passphrases, and how strong each is in bits. Every
 * character and word is chosen with randomBelow (random.ts), so each is
 * equally likely. */

import { randomBelow, secureBytes, type RandomBytes } from './random.ts'

export const CHARACTER_SETS = {
  lower: 'abcdefghijklmnopqrstuvwxyz',
  upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  digits: '0123456789',
  symbols: '!#$%&()*+,-.:;=?@[]^_{}~',
} as const
export type SetName = keyof typeof CHARACTER_SETS
export const SET_NAMES = Object.keys(CHARACTER_SETS) as SetName[]

/** Easy to mix up when a password is read and typed by hand. */
export const LOOKALIKES = 'Il1O0o'

export const MIN_LENGTH = 4
export const MAX_LENGTH = 128

export interface PasswordOptions {
  length: number
  sets: SetName[]
  /** Leave out the characters of LOOKALIKES. */
  noLookalikes: boolean
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, Math.floor(value) || min))

/** The characters of each chosen set that may be used. */
function pools({ sets, noLookalikes }: PasswordOptions): string[] {
  return SET_NAMES.filter((name) => sets.includes(name))
    .map((name) => [...CHARACTER_SETS[name]].filter((c) => !noLookalikes || !LOOKALIKES.includes(c)).join(''))
    .filter(Boolean)
}

/** A password with at least one character of every chosen set, because
 * that is what sign-up forms ask for. A draw that misses a set is thrown
 * away as a whole and drawn again, so every password that fits is equally
 * likely. Empty when no set is chosen. */
export function generatePassword(options: PasswordOptions, random: RandomBytes = secureBytes): string {
  const chosen = pools(options)
  if (chosen.length === 0) return ''
  const all = chosen.join('')
  const length = clamp(options.length, MIN_LENGTH, MAX_LENGTH)
  for (;;) {
    let out = ''
    for (let i = 0; i < length; i++) out += all[randomBelow(all.length, random)]
    if (chosen.every((pool) => [...out].some((c) => pool.includes(c)))) return out
  }
}

/** log2 of a positive whole number of any size. */
function log2(value: bigint): number {
  const bits = value.toString(2)
  // The first 53 bits carry all the precision a number has.
  const head = bits.slice(0, 53)
  return Math.log2(parseInt(head, 2)) + (bits.length - head.length)
}

/** The strength of generatePassword's result in bits: log2 of the number
 * of passwords it can give. That number is counted exactly. It is a little
 * below "pool size to the power of length", because passwords that miss a
 * chosen set are never given. */
export function passwordBits(options: PasswordOptions): number {
  const chosen = pools(options)
  if (chosen.length === 0) return 0
  const length = BigInt(clamp(options.length, MIN_LENGTH, MAX_LENGTH))
  const total = chosen.join('').length
  // Inclusion and exclusion: all passwords, minus those that miss one set,
  // plus those that miss two, and so on.
  let count = 0n
  for (let mask = 0; mask < 1 << chosen.length; mask++) {
    let left = total
    let missing = 0
    chosen.forEach((pool, i) => {
      if (mask & (1 << i)) {
        left -= pool.length
        missing++
      }
    })
    const ways = BigInt(left) ** length
    count += missing % 2 === 0 ? ways : -ways
  }
  return log2(count)
}

export const MIN_WORDS = 3
export const MAX_WORDS = 12

export const SEPARATORS = { hyphen: '-', space: ' ', dot: '.', none: '' } as const
export type Separator = keyof typeof SEPARATORS

export interface PassphraseOptions {
  words: number
  separator: Separator
  /** Start every word with a capital letter. */
  capitals: boolean
  /** Put a digit at the end, for forms that insist on one. */
  digit: boolean
}

/** Words drawn from `list`, each from the whole list, so a word may come
 * up twice. */
export function generatePassphrase(
  list: readonly string[],
  options: PassphraseOptions,
  random: RandomBytes = secureBytes,
): string {
  const count = clamp(options.words, MIN_WORDS, MAX_WORDS)
  const words = Array.from({ length: count }, () => {
    const word = list[randomBelow(list.length, random)]
    return options.capitals ? word[0].toUpperCase() + word.slice(1) : word
  })
  return words.join(SEPARATORS[options.separator]) + (options.digit ? String(randomBelow(10, random)) : '')
}

/** Capitals and the separator add nothing: an attacker is assumed to know
 * how the passphrase was made, only not which words were drawn. */
export function passphraseBits(listSize: number, options: PassphraseOptions): number {
  const count = clamp(options.words, MIN_WORDS, MAX_WORDS)
  return count * Math.log2(listSize) + (options.digit ? Math.log2(10) : 0)
}

/** The word list file as a list: one word per line. */
export function parseWordList(text: string): string[] {
  return text.split('\n').filter(Boolean)
}

export type Strength = 'weak' | 'fair' | 'strong'

/** The borders between the three words, in bits. */
export const WEAK_BELOW = 60
export const STRONG_FROM = 90

/** A rough word for a number of bits, for a secret that an attacker can
 * try offline as fast as their hardware allows. The borders are strict on
 * purpose: twelve random characters (at most 78 bits) are fair, and strong
 * starts at 15 characters of all four sets or seven words. */
export function strength(bits: number): Strength {
  return bits < WEAK_BELOW ? 'weak' : bits < STRONG_FROM ? 'fair' : 'strong'
}
