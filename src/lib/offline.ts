/** What the build needs to write the service worker (src/sw.js), which
 * keeps the site's files in the browser for use without a connection. */

/** The addresses the worker keeps, given every file of the build (paths
 * relative to the output folder, with forward slashes). All pages are the
 * same index.html, so one copy is kept, under "/". Nothing under
 * /.well-known/ is kept: no page uses those files (security.txt is for
 * people and programs that ask the server). Sorted, so that the same source
 * gives the same worker, byte for byte. */
export function offlineFiles(built: string[], worker = 'sw.js'): string[] {
  const files = built.filter(
    (path) => path !== worker && path !== 'index.html' && !path.endsWith('/index.html') && !path.startsWith('.well-known/'),
  )
  return ['/', ...files.map((path) => `/${path}`).sort()]
}

/** The worker as served: the build's commit and files, then the code. */
export function workerSource(build: string, files: string[], code: string): string {
  return `const BUILD = ${JSON.stringify(build)}\nconst FILES = ${JSON.stringify(files)}\n${code}`
}
