/** Compares two texts away from the page, so that the page stays usable
 * while texts of several megabytes are compared. The page ends the worker
 * to cancel a run it no longer needs. The worker can make no network
 * request (the site's Content Security Policy applies to it too). */

import { compare, splitLines, type Compared, type Options } from './diff.ts'

export type DiffRequest = { id: number; left: string; right: string; options: Options }
export type DiffReply = { id: number; compared: Compared | null }

onmessage = (event: MessageEvent<DiffRequest>) => {
  const { id, left, right, options } = event.data
  let compared: Compared | null
  try {
    compared = compare(splitLines(left), splitLines(right), options)
  } catch {
    compared = null
  }
  postMessage({ id, compared } satisfies DiffReply)
}
