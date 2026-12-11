import { REPO_URL } from '../lib/build'
import { formatDate, RELEASES } from '../lib/changelog'
import { CHANGELOG_TITLE } from '../lib/routes'
import { BackLink } from './BackLink'

/** What changed on the site, release by release: CHANGELOG.md as a page. */
export function ChangelogPage() {
  return (
    <>
      <BackLink />
      <h1 className="mt-0 mb-2 text-3xl font-semibold">{CHANGELOG_TITLE}</h1>
      <p className="mt-0 mb-0 max-w-2xl text-text-muted">
        What changed on this site, release by release, newest first. Each release is one commit of the{' '}
        <a href={REPO_URL} className="text-accent">
          public repository
        </a>
        , where this list is the file CHANGELOG.md.
      </p>

      {RELEASES.map((release) => (
        <section key={release.date} className="mt-10 max-w-2xl">
          <h2 className="mt-0 mb-3 text-xl font-semibold">
            <time dateTime={release.date}>{formatDate(release.date)}</time>
          </h2>
          <ul className="m-0 list-disc pl-5">
            {release.items.map((item) => (
              <li key={item} className="mb-1">
                {item}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  )
}
