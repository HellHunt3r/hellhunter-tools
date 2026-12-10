/** Formats and converts JSON and YAML away from the page, so that the page
 * stays usable while a text of several megabytes is read. The page ends the
 * worker to cancel a run it no longer needs. The worker can make no network
 * request (the site's Content Security Policy applies to it too). */

import { convert, type Converted, type Request } from './convert.ts'

export type ConvertRequest = Request & { id: number }
export type ConvertReply = { id: number; result: Converted }

onmessage = (event: MessageEvent<ConvertRequest>) => {
  const { id, ...request } = event.data
  let result: Converted
  try {
    result = convert(request)
  } catch {
    result = { ok: false, from: request.from === 'yaml' ? 'yaml' : 'json', message: 'The text could not be read.' }
  }
  postMessage({ id, result } satisfies ConvertReply)
}
