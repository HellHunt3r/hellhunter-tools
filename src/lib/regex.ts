/** Runs a regular expression over a text and reports the matches and their
 * groups. The expression is the browser's own (JavaScript) kind. A slow
 * expression blocks whoever runs this, so the page runs it in a worker it
 * can end (regex.worker.ts). */

/** The flags the tool offers, in the order they are written. */
export const FLAGS = ['g', 'i', 'm', 's', 'u', 'y'] as const
export type Flag = (typeof FLAGS)[number]

/** No more matches than this are reported; a text can hold millions. */
export const MOST = 2000

export interface Group {
  /** Counted from 1, in the order the groups open. */
  number: number
  name?: string
  /** Null for a group that took no part in the match. */
  value: string | null
}

export interface Match {
  /** Positions in the text, in UTF-16 units as JavaScript counts them. */
  start: number
  end: number
  groups: Group[]
}

export type Found = { ok: true; matches: Match[]; more: boolean } | { ok: false; error: string }

export interface Search {
  pattern: string
  flags: string
  text: string
}

/** The name of every capturing group, or null for one without a name, in
 * the order the groups are numbered. */
export function groupNames(pattern: string): (string | null)[] {
  const names: (string | null)[] = []
  let inClass = false
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i]
    if (c === '\\') i++
    else if (inClass) inClass = c !== ']'
    else if (c === '[') inClass = true
    else if (c === '(') {
      if (pattern[i + 1] !== '?') names.push(null)
      else {
        const named = /^\(\?<([^=!>][^>]*)>/.exec(pattern.slice(i))
        if (named) names.push(named[1])
      }
    }
  }
  return names
}

export function findMatches({ pattern, flags, text }: Search, most = MOST): Found {
  let re: RegExp
  try {
    re = new RegExp(pattern, flags)
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'The expression is not valid.' }
  }
  let names = groupNames(pattern)
  const matches: Match[] = []
  let more = false
  for (;;) {
    const found = re.exec(text)
    if (!found) break
    if (matches.length === most) {
      more = true
      break
    }
    if (names.length !== found.length - 1) names = Array.from({ length: found.length - 1 }, () => null)
    matches.push({
      start: found.index,
      end: found.index + found[0].length,
      groups: names.map((name, i) => ({
        number: i + 1,
        ...(name === null ? {} : { name }),
        value: found[i + 1] ?? null,
      })),
    })
    if (!re.global) break
    // An empty match would be found again at the same place for ever.
    if (found[0] === '') {
      const pair = re.unicode && (text.codePointAt(re.lastIndex) ?? 0) > 0xffff
      re.lastIndex += pair ? 2 : 1
      if (re.lastIndex > text.length) break
    }
  }
  return { ok: true, matches, more }
}

export interface Piece {
  text: string
  /** The index of the match this stretch is, or null for text between matches. */
  match: number | null
}

/** The text cut into matched and unmatched stretches, in order. An empty
 * match gives an empty piece, so that it can still be shown. */
export function pieces(text: string, matches: Match[]): Piece[] {
  const out: Piece[] = []
  let at = 0
  matches.forEach((match, index) => {
    if (match.start > at) out.push({ text: text.slice(at, match.start), match: null })
    out.push({ text: text.slice(match.start, match.end), match: index })
    at = match.end
  })
  if (at < text.length) out.push({ text: text.slice(at), match: null })
  return out
}
