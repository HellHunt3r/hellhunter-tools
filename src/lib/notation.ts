/** How numbers are written: with a point as the decimal mark and commas
 * between thousands, or the other way round. Every number the site shows
 * goes through here, so a page never mixes the two. */

/** 'point': 1,234.5, as in the United States and Britain. 'comma': 1.234,5,
 * as in Germany and much of Europe. */
export type Mark = 'point' | 'comma'

export const DECIMAL: Record<Mark, string> = { point: '.', comma: ',' }
/** The sign between thousands: the decimal mark of the other notation. */
export const GROUP: Record<Mark, string> = { point: ',', comma: '.' }

let local: Mark | undefined

/** The way the browser's own language writes numbers. */
export function localMark(): Mark {
  if (local === undefined) {
    const decimal = new Intl.NumberFormat().formatToParts(1.5).find((part) => part.type === 'decimal')?.value
    local = decimal === ',' ? 'comma' : 'point'
  }
  return local
}

/** "16,777,216" or "16.777.216": a whole number to read, not to copy into
 * a sum, with its thousands apart. */
export function grouped(count: number | bigint, mark: Mark = localMark()): string {
  return count.toString().replace(/\B(?=(\d{3})+(?!\d))/g, GROUP[mark])
}

/** "1.5" or "1,5": a number with a fixed count of decimal places. */
export function fixed(value: number, places: number, mark: Mark = localMark()): string {
  return value.toFixed(places).replace('.', DECIMAL[mark])
}
