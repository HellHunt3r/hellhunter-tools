import { ABOUT_PATH, ABOUT_TITLE, CHANGELOG_PATH, CHANGELOG_TITLE, PRIVACY_PATH, PRIVACY_TITLE } from './routes.ts'
import { TOOLS, type Tool } from './tools.ts'

/** A page offered in place of an address that has none. */
export interface Suggestion {
  path: string
  name: string
  /** Set when the page is a tool. */
  tool?: Tool
}

/** How many single-letter changes (add, drop, replace) turn `a` into `b`. */
export function editDistance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    row = next
  }
  return row[b.length]
}

/** The page somebody most likely meant with an address that has no page,
 * or null when nothing is close. Looked at is the last part of the path,
 * in lower case and without ".html". In this order:
 *   1. a tool's keyword, exactly             /guid   → UUID generator
 *   2. the start of a page's address, or an
 *      address that starts with a page's,
 *      from three letters on                 /pass   → Password generator
 *   3. the address with the fewest typing
 *      mistakes: at most two, and at most
 *      one for an address of up to four
 *      letters, where two would match
 *      almost anything                       /uiid   → UUID generator
 * Where two pages are equally close, the first in list order wins. */
export function suggestPage(pathname: string, tools: Tool[] = TOOLS): Suggestion | null {
  const parts = pathname.toLowerCase().split('/').filter(Boolean)
  const typed = (parts[parts.length - 1] ?? '').replace(/\.html?$/, '')
  if (typed === '') return null

  const ready = tools.filter((t) => t.ready)
  const pages: Suggestion[] = [
    ...ready.map((tool) => ({ path: `/${tool.slug}`, name: tool.name, tool })),
    { path: PRIVACY_PATH, name: PRIVACY_TITLE },
    { path: ABOUT_PATH, name: ABOUT_TITLE },
    { path: CHANGELOG_PATH, name: CHANGELOG_TITLE },
  ]

  const spaced = typed.replace(/[-_+]|%20/g, ' ')
  const byKeyword = pages.find((page) => page.tool?.keywords.includes(spaced))
  if (byKeyword) return byKeyword

  if (typed.length >= 3) {
    const byStart = pages.find((page) => {
      const slug = page.path.slice(1)
      return slug.startsWith(typed) || (slug.length >= 3 && typed.startsWith(slug))
    })
    if (byStart) return byStart
  }

  let best: Suggestion | null = null
  let fewest = Infinity
  for (const page of pages) {
    const slug = page.path.slice(1)
    const distance = editDistance(typed, slug)
    if (distance <= (slug.length <= 4 ? 1 : 2) && distance < fewest) {
      best = page
      fewest = distance
    }
  }
  return best
}
