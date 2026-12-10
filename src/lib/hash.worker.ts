/** Hashes one file away from the page, so the page stays usable while a
 * large file is read. One worker per file: the page ends the worker to
 * cancel. The worker gets the file from the page and can make no network
 * request (the site's Content Security Policy applies to it too). */

import { hashBlob, type Algorithm } from './hash.ts'

export type HashRequest = { file: Blob; algorithm: Algorithm }
export type HashReply =
  | { type: 'progress'; done: number }
  | { type: 'done'; hex: string }
  | { type: 'error'; message: string }

const reply = (message: HashReply) => postMessage(message)

onmessage = async (event: MessageEvent<HashRequest>) => {
  const { file, algorithm } = event.data
  try {
    reply({ type: 'done', hex: await hashBlob(file, algorithm, (done) => reply({ type: 'progress', done })) })
  } catch {
    // A file that was moved, deleted or changed while it was read.
    reply({ type: 'error', message: 'The file could not be read. It may have been moved or changed; choose it again.' })
  }
}
