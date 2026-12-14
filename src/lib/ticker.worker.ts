/** Says "now" once a second, on the second. A browser slows the timers of
 * a page in a tab that is not in front, down to one a minute, and the
 * clock in the tab's title and the end of a timer would come late. The
 * timers of a worker are left alone. Each tick is aimed at the next full
 * second anew, so a late one does not make the following ones late. It can
 * make no network request (the site's Content Security Policy applies to
 * it too). */

function tick() {
  postMessage(Date.now())
  setTimeout(tick, 1000 - (Date.now() % 1000))
}

setTimeout(tick, 1000 - (Date.now() % 1000))
