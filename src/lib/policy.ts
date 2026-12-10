/** The Content Security Policy the web server sends with every page and
 * file (nginx/security-headers.conf), one entry per directive with what it
 * means for a visitor, and the separate one of the service worker. The privacy page shows this list; policy.test.ts fails when
 * it and the server's configuration disagree. */

import { serverOrigins } from './tools.ts'

export interface Directive {
  name: string
  value: string
  meaning: string
}

/** The addresses of the tools marked as asking the server (src/lib/tools.ts),
 * or none at all when no tool is. */
const ASKED = serverOrigins().join(' ') || "'none'"

export const POLICY: Directive[] = [
  { name: 'default-src', value: "'none'", meaning: 'Nothing is allowed unless a later entry allows it.' },
  { name: 'script-src', value: "'self'", meaning: 'Scripts come from files of this site only. No inline script, no script from another host.' },
  { name: 'style-src', value: "'self'", meaning: 'The same for style sheets.' },
  { name: 'img-src', value: "'self'", meaning: 'The same for images, so no tracking pixel can be loaded.' },
  { name: 'font-src', value: "'self'", meaning: 'The same for fonts.' },
  {
    name: 'connect-src',
    value: ASKED,
    meaning:
      'A page may make a network request to these addresses only: the ones of the tools marked “Asks a server”. No other request is possible from a page, not even to this site’s own name.',
  },
  {
    name: 'worker-src',
    value: "'self'",
    meaning: 'A tool may compute in the background with code of this site. The policy binds that code too.',
  },
  { name: 'base-uri', value: "'none'", meaning: 'The page cannot be told to read its addresses relative to another site.' },
  { name: 'form-action', value: "'none'", meaning: 'No form can send anything anywhere.' },
  { name: 'frame-ancestors', value: "'none'", meaning: 'No other site can show these pages inside its own.' },
]

/** The policy of the service worker (src/sw.js; `location = /sw.js` in
 * nginx/site.conf). A worker of this kind is bound by the policy sent with
 * its own file, not by the pages' one above. */
export const WORKER_POLICY: Directive[] = [
  { name: 'default-src', value: "'none'", meaning: 'Nothing is allowed unless a later entry allows it.' },
  {
    name: 'connect-src',
    value: "'self'",
    meaning:
      'The worker may fetch from this site, which it does to keep the site’s files, and from nowhere else: not even the addresses of the tools marked “Asks a server”.',
  },
  { name: 'frame-ancestors', value: "'none'", meaning: 'No other site can show the file inside its own pages.' },
]

/** The header value as the server sends it. */
export function policyHeader(policy: Directive[] = POLICY): string {
  return policy.map((d) => `${d.name} ${d.value}`).join('; ')
}
