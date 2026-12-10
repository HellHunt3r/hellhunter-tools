/** Runs a regular expression away from the page. Some expressions take
 * minutes or longer on an unlucky text, and nothing can interrupt one from
 * the inside: the page ends this worker when a run takes too long. The
 * worker says when it starts, so that the time it takes to load does not
 * count. It can make no network request (the site's Content Security
 * Policy applies to it too). */

import { findMatches, type Found, type Search } from './regex.ts'

export type RegexRequest = Search & { id: number }
export type RegexReply = { id: number; started: true } | { id: number; result: Found }

onmessage = (event: MessageEvent<RegexRequest>) => {
  const { id, ...search } = event.data
  postMessage({ id, started: true } satisfies RegexReply)
  let result: Found
  try {
    result = findMatches(search)
  } catch {
    result = { ok: false, error: 'The expression could not be run.' }
  }
  postMessage({ id, result } satisfies RegexReply)
}
