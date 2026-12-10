/** Unbiased random choices. All randomness comes from
 * crypto.getRandomValues, the browser's secure source.
 *
 * "Unbiased" is the point of this file. The usual shortcut, a random number
 * modulo the size of the range, makes some results more likely than others
 * whenever the size does not divide the number of possible random values.
 * randomBelow throws such a draw away and draws again instead. */

export type RandomBytes = (length: number) => Uint8Array

export const secureBytes: RandomBytes = (length) => crypto.getRandomValues(new Uint8Array(length))

/** 2^53: the count of values one draw can have, and the largest range. */
const DRAW_SIZE = 2 ** 53

/** A whole number from 0 up to, not including, `size`. Every result is
 * equally likely. `size` is between 1 and 2^53. */
export function randomBelow(size: number, random: RandomBytes = secureBytes): number {
  if (!Number.isInteger(size) || size < 1 || size > DRAW_SIZE) throw new RangeError('size must be between 1 and 2^53')
  // The draws from `limit` upwards are the uneven rest: with them, the low
  // results would come up once more often than the high ones.
  const limit = DRAW_SIZE - (DRAW_SIZE % size)
  for (;;) {
    const bytes = random(7)
    // 53 bits: 5 from the first byte, 48 from the other six.
    let draw = bytes[0] & 0x1f
    for (let i = 1; i < 7; i++) draw = draw * 256 + bytes[i]
    if (draw < limit) return draw % size
  }
}

/** A whole number from `min` to `max`, both included. */
export function randomInt(min: number, max: number, random: RandomBytes = secureBytes): number {
  if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max)) throw new RangeError('min and max must be whole numbers')
  if (max < min) throw new RangeError('max must not be below min')
  if (max - min >= DRAW_SIZE) throw new RangeError('the range is too large')
  return min + randomBelow(max - min + 1, random)
}

/** The items in a random order (Fisher-Yates); every order is equally
 * likely. The input is left as it is. */
export function shuffle<T>(items: readonly T[], random: RandomBytes = secureBytes): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomBelow(i + 1, random)
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/** `count` items, in the order they were drawn. Without repeats an item is
 * drawn at most once, so the count is capped at the number of items; with
 * repeats every draw is from the whole list. */
export function pick<T>(items: readonly T[], count: number, repeats = false, random: RandomBytes = secureBytes): T[] {
  if (items.length === 0 || count < 1) return []
  if (repeats) return Array.from({ length: count }, () => items[randomBelow(items.length, random)])
  // The start of a shuffle: only as many swaps as items are wanted.
  const pool = [...items]
  const wanted = Math.min(count, pool.length)
  for (let i = 0; i < wanted; i++) {
    const j = i + randomBelow(pool.length - i, random)
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  return pool.slice(0, wanted)
}

/** `count` whole numbers from `min` to `max`. Without repeats the count is
 * capped at the size of the range. */
export function randomInts(
  min: number,
  max: number,
  count: number,
  repeats = true,
  random: RandomBytes = secureBytes,
): number[] {
  if (repeats) return Array.from({ length: count }, () => randomInt(min, max, random))
  randomInt(min, max, random) // the same checks of the range
  const wanted = Math.min(count, max - min + 1)
  // Draw and skip what was drawn before. A list of the whole range to
  // shuffle would not fit in memory for a large one. While less than half
  // of the range is taken, a draw is new more often than not.
  const seen = new Set<number>()
  if (wanted * 2 <= max - min + 1) {
    while (seen.size < wanted) seen.add(randomInt(min, max, random))
    return [...seen]
  }
  return pick(
    Array.from({ length: max - min + 1 }, (_, i) => min + i),
    wanted,
    false,
    random,
  )
}

/** The lines of a text that have something on them, without the spaces
 * around it: how the list tools read what is typed. */
export function lines(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
}
