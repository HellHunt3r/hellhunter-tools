import text from '../../CHANGELOG.md?raw'

export type Release = { date: string; items: string[] }

/** Reads the few kinds of line CHANGELOG.md has: "## 2026-12-11" starts a
 * release and "- text" is one change of it. What comes before the first
 * release is the file's own title and introduction, which the page does not
 * show. Any other line is returned in `unknown`, so that a test can refuse
 * it: a line the page would silently drop is a mistake in the file. */
export function parseChangelog(source: string): { releases: Release[]; unknown: string[] } {
  const releases: Release[] = []
  const unknown: string[] = []
  for (const raw of source.split('\n')) {
    const line = raw.trimEnd()
    const heading = /^## (\d{4}-\d{2}-\d{2})$/.exec(line)
    if (heading) {
      releases.push({ date: heading[1], items: [] })
    } else if (releases.length === 0 || line === '') {
      continue
    } else if (line.startsWith('- ') && line.length > 2) {
      releases[releases.length - 1].items.push(line.slice(2).trim())
    } else {
      unknown.push(line)
    }
  }
  return { releases, unknown }
}

/** The releases of the site, newest first, as CHANGELOG.md lists them. The
 * file is read when the site is built, so the page asks nobody for it. */
export const RELEASES: Release[] = parseChangelog(text).releases

/** "2026-12-11" as "11 December 2026". Written out by hand, so every
 * visitor reads the same date whatever their browser's language is. */
export function formatDate(date: string): string {
  const months = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ]
  const [year, month, day] = date.split('-').map(Number)
  return `${day} ${months[month - 1]} ${year}`
}
