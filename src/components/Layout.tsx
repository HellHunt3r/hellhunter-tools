import type { ReactNode } from 'react'
import { BUILD_COMMIT, REPO_URL } from '../lib/build'
import { PRIVACY_PATH, PRIVACY_TITLE } from '../lib/routes'

/** The frame every page shares: the site name on top, the promises and the
 * source link at the bottom. */
export function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-screen max-w-4xl flex-col px-4 sm:px-6">
      <header className="flex items-center justify-between py-5">
        <a href="/" className="flex items-center gap-2.5 text-lg font-semibold text-text no-underline">
          <img src="/favicon.svg" alt="" width={28} height={28} />
          HellHunter Tools
        </a>
        <a href={REPO_URL} className="text-sm text-text-muted hover:text-accent">
          Source
        </a>
      </header>

      <main className="flex-1 pb-12">{children}</main>

      <footer className="border-t border-border py-6 text-sm text-text-muted">
        <p className="m-0">
          The tools run in your browser. No adverts, no tracking, no cookies. A tool that has to ask this site’s server
          is clearly marked before you open it; no other tool sends anything anywhere.
        </p>
        <p className="mt-2 mb-0">
          <a href={PRIVACY_PATH} className="text-accent">
            {PRIVACY_TITLE}
          </a>
          {' · '}
          <a href={REPO_URL} className="text-accent">
            Open source
          </a>
          {BUILD_COMMIT && (
            <>
              {' · built from commit '}
              <a href={`${REPO_URL}/commit/${BUILD_COMMIT}`} className="font-mono text-accent">
                {BUILD_COMMIT.slice(0, 7)}
              </a>
            </>
          )}
        </p>
      </footer>
    </div>
  )
}
