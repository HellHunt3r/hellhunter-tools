/** Helpers for tools that take texts of several megabytes.
 *
 * A browser lays out megabytes of text in a text box very slowly, and every
 * key press then takes a second. Above LARGE characters a box shows only
 * the beginning; the whole text is still read, copied and downloaded. */

export const LARGE = 300_000
const SHOWN = 100_000

/** The whole text, or the first lines of a large one. */
export function beginning(text: string): string {
  if (text.length <= LARGE) return text
  const cut = text.lastIndexOf('\n', SHOWN)
  return text.slice(0, cut > 0 ? cut : SHOWN)
}

/** "512 kB" or "3.2 MB", counted in characters. */
export function size(text: string): string {
  return text.length < 1_000_000 ? `${Math.round(text.length / 1000)} kB` : `${(text.length / 1_000_000).toFixed(1)} MB`
}

/** Saves a text as a file. The link is made and used on the page; nothing
 * is sent anywhere. */
export function download(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}
