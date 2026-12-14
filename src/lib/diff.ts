/** Compares two texts line by line and says which lines were removed, added
 * or changed, and inside a changed line which words. The comparison is the
 * one `diff` and `git` make: the fewest removed and added lines that turn
 * the first text into the second (Myers, "An O(ND) Difference Algorithm",
 * 1986, in its linear-space form). */

import { grouped } from './notation'

export interface Options {
  ignoreCase: boolean
  /** Runs of white space count as one space, and none at the ends of a line. */
  ignoreSpace: boolean
}

/** A text as lines. A line break at the very end closes the last line and
 * does not start an empty one, as in every editor. */
export interface Lines {
  lines: string[]
  /** Whether the text ends with a line break. True for an empty text. */
  finalNewline: boolean
  /** Whether lines end the Windows way (CR LF). The CR is not kept. */
  crlf: boolean
}

export function splitLines(text: string): Lines {
  if (text === '') return { lines: [], finalNewline: true, crlf: false }
  const lines = text.split('\n')
  const finalNewline = lines[lines.length - 1] === ''
  if (finalNewline) lines.pop()
  let crlf = false
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].endsWith('\r')) {
      lines[i] = lines[i].slice(0, -1)
      crlf = true
    }
  }
  return { lines, finalNewline, crlf }
}

/** A piece of a changed line: the same on both sides, or not. */
export interface Part {
  text: string
  changed: boolean
}

/** A stretch of the comparison. Lines are counted from 0. In a change, the
 * first removed line stands against the first added one and so on;
 * `parts[i]` marks what differs inside the i-th such pair, or is null when
 * the two lines have too little in common for that to help. */
export type Block =
  | { kind: 'same'; left: number; right: number; count: number }
  | { kind: 'change'; left: number; removed: number; right: number; added: number; parts: ([Part[], Part[]] | null)[] }

export interface Compared {
  blocks: Block[]
  /** Lines that stand against another line, and those that do not. */
  changed: number
  removed: number
  added: number
  /** True when the texts differ in too many places for the fewest changes
   * to be found in reasonable time; some stretch is then shown as removed
   * and added as a whole. */
  capped: boolean
}

/** Marks the elements of `a` and `b` that are not part of a longest common
 * subsequence. `limit` bounds the work: a stretch that needs more than
 * about twice that many changes is given up and marked as a whole. */
export function changes(
  a: ArrayLike<number>,
  b: ArrayLike<number>,
  limit: number,
): { removed: Uint8Array; added: Uint8Array; capped: boolean } {
  const removed = new Uint8Array(a.length)
  const added = new Uint8Array(b.length)
  let capped = false

  // The furthest point reached on each diagonal, from the start (forward)
  // and from the end (backward); -1 where none is reached.
  const most = Math.min(limit, Math.ceil((a.length + b.length) / 2)) + 1
  const offset = most + 1
  const forward = new Int32Array(2 * most + 3)
  const backward = new Int32Array(2 * most + 3)

  // The boxes still to compare: a from, a to, b from, b to.
  const todo = [0, a.length, 0, b.length]
  while (todo.length > 0) {
    let bHi = todo.pop()!
    let bLo = todo.pop()!
    let aHi = todo.pop()!
    let aLo = todo.pop()!
    while (aLo < aHi && bLo < bHi && a[aLo] === b[bLo]) {
      aLo++
      bLo++
    }
    while (aLo < aHi && bLo < bHi && a[aHi - 1] === b[bHi - 1]) {
      aHi--
      bHi--
    }
    if (aLo === aHi) {
      added.fill(1, bLo, bHi)
      continue
    }
    if (bLo === bHi) {
      removed.fill(1, aLo, aHi)
      continue
    }

    // Find the middle of a shortest way through the box: walk from both
    // corners at once, one change more each round, until the two meet.
    const n = aHi - aLo
    const m = bHi - bLo
    const delta = n - m
    const odd = (delta & 1) !== 0
    const rounds = Math.min(limit, Math.ceil((n + m) / 2))
    // The meeting place, as two points in the box: the halves before the
    // first and after the second are compared on their own.
    let x1 = -1
    let y1 = 0
    let x2 = 0
    let y2 = 0

    search: for (let d = 0; d <= rounds; d++) {
      for (const back of [false, true]) {
        const v = back ? backward : forward
        const other = back ? forward : backward
        v[offset - d - 1] = -1
        v[offset + d + 1] = -1
        for (let k = -d; k <= d; k += 2) {
          if (k < -m || k > n) {
            v[offset + k] = -1
            continue
          }
          let x: number
          if (d === 0) x = 0
          else {
            // One step down from the diagonal above, or right from the one below,
            // whichever gets further and stays inside the box.
            const down = v[offset + k + 1]
            const right = v[offset + k - 1]
            const viaDown = down >= 0 && down - k <= m ? down : -1
            const viaRight = right >= 0 && right + 1 <= n ? right + 1 : -1
            x = Math.max(viaDown, viaRight)
            if (x < 0) {
              v[offset + k] = -1
              continue
            }
          }
          let y = x - k
          const x0 = x
          const y0 = y
          if (back) {
            while (x < n && y < m && a[aHi - 1 - x] === b[bHi - 1 - y]) {
              x++
              y++
            }
          } else {
            while (x < n && y < m && a[aLo + x] === b[bLo + y]) {
              x++
              y++
            }
          }
          v[offset + k] = x

          // The other direction's diagonal that is the same line in the box.
          const mirror = delta - k
          const reach = back ? d : d - 1
          if (odd !== back && mirror >= -reach && mirror <= reach) {
            const met = other[offset + mirror]
            if (met >= 0 && x + met >= n) {
              if (back) [x1, y1, x2, y2] = [n - x, m - y, n - x0, m - y0]
              else [x1, y1, x2, y2] = [x0, y0, x, y]
              break search
            }
          }
        }
      }
    }

    const whole = (x1 === n && y1 === m) || (x2 === 0 && y2 === 0)
    if (x1 < 0 || whole) {
      capped = true
      removed.fill(1, aLo, aHi)
      added.fill(1, bLo, bHi)
      continue
    }
    todo.push(aLo, aLo + x1, bLo, bLo + y1, aLo + x2, aHi, bLo + y2, bHi)
  }
  return { removed, added, capped }
}

/** Gives every different string its own number, so that comparing two
 * lines is comparing two numbers. */
function numbering(): (key: string) => number {
  const known = new Map<string, number>()
  return (key) => {
    let id = known.get(key)
    if (id === undefined) {
      id = known.size
      known.set(key, id)
    }
    return id
  }
}

function keyOf(line: string, options: Options): string {
  let key = line
  if (options.ignoreSpace) key = key.replace(/\s+/g, ' ').trim()
  if (options.ignoreCase) key = key.toLowerCase()
  return key
}

/** Words, runs of white space, and every other character by itself. */
const TOKEN = /\s+|[\p{L}\p{N}_]+|[^\s\p{L}\p{N}_]/gu

/** Longer lines are not compared word by word. */
const LONGEST_LINE = 2000
/** A change of more lines than this gets no marks inside its lines. */
const MOST_PAIRS = 500
/** Below this share of common text, two lines are shown as unrelated. */
const ALIKE = 0.35

/** What differs between two lines, as the parts of each. Null when the lines
 * are too long or have too little in common. */
export function diffWords(left: string, right: string): [Part[], Part[]] | null {
  if (left.length > LONGEST_LINE || right.length > LONGEST_LINE) return null
  const number = numbering()
  const a = left.match(TOKEN) ?? []
  const b = right.match(TOKEN) ?? []
  const found = changes(a.map(number), b.map(number), 200)
  if (found.capped) return null

  const solid = (token: string) => (/^\s/.test(token) ? 0 : token.length)
  const build = (tokens: string[], flags: Uint8Array): { parts: Part[]; common: number; all: number } => {
    const parts: Part[] = []
    let common = 0
    let all = 0
    tokens.forEach((text, i) => {
      const changed = flags[i] === 1
      all += solid(text)
      if (!changed) common += solid(text)
      const last = parts[parts.length - 1]
      if (last && last.changed === changed) last.text += text
      else parts.push({ text, changed })
    })
    return { parts, common, all }
  }
  const one = build(a, found.removed)
  const two = build(b, found.added)
  if (one.common < ALIKE * Math.max(one.all, two.all)) return null
  return [one.parts, two.parts]
}

/** How many changes the search may need at most before a stretch is given
 * up (see `changes`). Two texts with a few thousand changed lines are still
 * compared exactly, in well under a second. */
const LIMIT = 3000

export function compare(a: Lines, b: Lines, options: Options): Compared {
  const number = numbering()
  const ids = (lines: string[]) => Int32Array.from(lines, (line) => number(keyOf(line, options)))
  const found = changes(ids(a.lines), ids(b.lines), LIMIT)

  const out: Compared = { blocks: [], changed: 0, removed: 0, added: 0, capped: found.capped }
  let i = 0
  let j = 0
  while (i < a.lines.length || j < b.lines.length) {
    const left = i
    const right = j
    if (found.removed[i] !== 1 && found.added[j] !== 1) {
      while (i < a.lines.length && j < b.lines.length && found.removed[i] !== 1 && found.added[j] !== 1) {
        i++
        j++
      }
      out.blocks.push({ kind: 'same', left, right, count: i - left })
      continue
    }
    while (i < a.lines.length && found.removed[i] === 1) i++
    while (j < b.lines.length && found.added[j] === 1) j++
    const removed = i - left
    const added = j - right
    const pairs = Math.min(removed, added)
    const parts: ([Part[], Part[]] | null)[] = []
    for (let p = 0; p < pairs; p++) {
      parts.push(pairs > MOST_PAIRS ? null : diffWords(a.lines[left + p], b.lines[right + p]))
    }
    out.blocks.push({ kind: 'change', left, removed, right, added, parts })
    out.changed += pairs
    out.removed += removed - pairs
    out.added += added - pairs
  }
  return out
}

const count = (n: number, what: string) => `${grouped(n)} ${what}${n === 1 ? '' : 's'}`

/** "2 lines changed, 1 line added, 3 lines removed". */
export function summary(compared: Compared): string {
  const { changed, added, removed } = compared
  if (changed + added + removed === 0) return 'The two texts are the same.'
  const said = [
    changed > 0 ? `${count(changed, 'line')} changed` : '',
    added > 0 ? `${count(added, 'line')} added` : '',
    removed > 0 ? `${count(removed, 'line')} removed` : '',
  ]
  return said.filter(Boolean).join(', ')
}

/** What the comparison leaves out or could not do, for a remark below it. */
export function remarks(a: Lines, b: Lines, compared: Compared): string[] {
  const out: string[] = []
  if (compared.capped) {
    out.push(
      'The texts differ in very many places, so parts of them are shown as removed and added as a whole instead of line by line.',
    )
  }
  if (a.lines.length > 0 && b.lines.length > 0) {
    if (a.crlf !== b.crlf) {
      const [win, unix] = a.crlf ? ['original', 'changed text'] : ['changed text', 'original']
      out.push(`The ${win} has Windows line endings (CR LF) and the ${unix} does not. This is not counted as a change.`)
    }
    if (a.finalNewline !== b.finalNewline) {
      out.push(`Only the ${a.finalNewline ? 'original' : 'changed text'} ends with a line break. This is not counted as a change.`)
    }
  }
  return out
}

/** The comparison as text in the unified format of `diff -u`, with three
 * unchanged lines around every change. Without the ignore options it is a
 * patch that turns the first text into the second, apart from Windows line
 * endings, which are not kept. */
export function unified(a: Lines, b: Lines, blocks: Block[], context = 3): string {
  const NO_BREAK = '\\ No newline at end of file'
  const openA = (i: number) => !a.finalNewline && i === a.lines.length - 1
  const openB = (j: number) => !b.finalNewline && j === b.lines.length - 1

  // Two equal last lines are not equal for a patch when only one of them
  // ends with a line break: such a pair becomes a change.
  const exact: Block[] = []
  for (const block of blocks) {
    if (block.kind === 'change') {
      exact.push(block)
      continue
    }
    // Only the last line of a text can lack its line break.
    const ends = [a.lines.length - 1 - block.left, b.lines.length - 1 - block.right]
      .filter((o, i, both) => o >= 0 && o < block.count && both.indexOf(o) === i)
      .sort((one, two) => one - two)
    let from = 0
    for (const o of ends) {
      if (openA(block.left + o) === openB(block.right + o)) continue
      if (o > from) exact.push({ kind: 'same', left: block.left + from, right: block.right + from, count: o - from })
      exact.push({ kind: 'change', left: block.left + o, removed: 1, right: block.right + o, added: 1, parts: [null] })
      from = o + 1
    }
    if (block.count > from) {
      exact.push({ kind: 'same', left: block.left + from, right: block.right + from, count: block.count - from })
    }
  }
  if (!exact.some((block) => block.kind === 'change')) return ''

  const out = ['--- original', '+++ changed']
  let hunk: string[] = []
  let start = [0, 0]
  let size = [0, 0]
  const open = (left: number, right: number) => {
    hunk = []
    start = [left, right]
    size = [0, 0]
  }
  const close = () => {
    if (hunk.length === 0) return
    // An empty side is named by the line before it.
    const range = (side: number) => `${size[side] === 0 ? start[side] : start[side] + 1},${size[side]}`
    out.push(`@@ -${range(0)} +${range(1)} @@`, ...hunk)
    hunk = []
  }
  const keep = (left: number, lines: number) => {
    for (let o = 0; o < lines; o++) {
      hunk.push(` ${a.lines[left + o]}`)
      if (openA(left + o)) hunk.push(NO_BREAK)
    }
    size[0] += lines
    size[1] += lines
  }

  exact.forEach((block, index) => {
    if (block.kind === 'change') {
      if (index === 0) open(block.left, block.right)
      for (let o = 0; o < block.removed; o++) {
        hunk.push(`-${a.lines[block.left + o]}`)
        if (openA(block.left + o)) hunk.push(NO_BREAK)
      }
      for (let o = 0; o < block.added; o++) {
        hunk.push(`+${b.lines[block.right + o]}`)
        if (openB(block.right + o)) hunk.push(NO_BREAK)
      }
      size[0] += block.removed
      size[1] += block.added
      return
    }
    const first = index === 0
    const last = index === exact.length - 1
    if (!first && !last && block.count <= 2 * context) {
      keep(block.left, block.count)
      return
    }
    if (!first) {
      keep(block.left, Math.min(context, block.count))
      close()
    }
    if (!last) {
      const lines = Math.min(context, block.count)
      open(block.left + block.count - lines, block.right + block.count - lines)
      keep(block.left + block.count - lines, lines)
    }
  })
  close()
  return `${out.join('\n')}\n`
}
