import type { ReactNode } from 'react'
import { BUILD_COMMIT, CONTACT_URL, PRIVACY_POLICY_URL, REPO_URL, TERMS_URL } from '../lib/build'
import { TAP_LINK } from './styles'
import { ToolSearch } from './ToolSearch'
import { ABOUT_PATH, CHANGELOG_PATH, PRIVACY_PATH, PRIVACY_TITLE } from '../lib/routes'

/** The frame every page shares: the site name and the links to the privacy
 * page (drawn as a pill, so it stands out), the about page and the source on
 * top; the promises, the commit the site was built from, and the links to
 * the privacy policy, the terms and the contact page on hellhunter.dev at
 * the bottom.
 * Every page but the start page, which has the search on it, also carries
 * the tool search that "/" opens. */
export function Layout({ children, home = false }: { children: ReactNode; home?: boolean }) {
  return (
    <div className="mx-auto flex min-h-screen max-w-4xl flex-col px-4 sm:px-6">
      <header className="flex items-center justify-between py-5">
        <a href="/" className="flex items-center gap-2.5 text-lg font-semibold whitespace-nowrap text-text no-underline max-sm:min-h-11">
          <img src="/favicon.svg" alt="" width={28} height={28} />
          HellHunter Tools
        </a>
        <nav className="flex items-center gap-4">
          <a
            href={PRIVACY_PATH}
            className={`rounded-full border border-accent px-3 py-1 text-sm font-medium text-accent no-underline hover:bg-accent hover:text-bg ${TAP_LINK}`}
          >
            <span className="sm:hidden">Privacy</span>
            <span className="hidden sm:inline">{PRIVACY_TITLE}</span>
          </a>
          <a href={ABOUT_PATH} className={`text-sm text-text-muted hover:text-accent max-sm:justify-center ${TAP_LINK}`}>
            About
          </a>
          {/* On a narrow screen the source link is in the footer only. */}
          <a href={REPO_URL} className="hidden text-sm text-text-muted hover:text-accent sm:inline">
            Source
          </a>
        </nav>
      </header>

      <main className="flex-1 pb-12">{children}</main>

      <footer className="border-t border-border py-6 text-sm text-text-muted">
        <p className="m-0">
          The tools run in your browser. No adverts, no tracking, no cookies. A tool that has to ask this site’s server
          is clearly marked before you open it; no other tool sends anything anywhere.
        </p>
        <p className="mt-2 mb-0">
          <a href={REPO_URL} className={`text-accent ${TAP_LINK}`}>
            Open source
          </a>
          {BUILD_COMMIT && (
            <>
              {' · built from commit '}
              <a href={`${REPO_URL}/commit/${BUILD_COMMIT}`} className={`font-mono text-accent ${TAP_LINK}`}>
                {BUILD_COMMIT.slice(0, 7)}
              </a>
            </>
          )}
          {' · '}
          <a href={CHANGELOG_PATH} className={`text-accent ${TAP_LINK}`}>
            What’s new
          </a>
        </p>
        {/* A line of their own: these three leave the site, and on a narrow
            screen the line above is full. */}
        <p className="mt-2 mb-0 max-sm:mt-0">
          <a href={PRIVACY_POLICY_URL} className={`text-accent ${TAP_LINK}`}>
            Privacy policy
          </a>
          {' · '}
          {/* Shorter than the hit area on a narrow screen: centred in it, so
              the gap is the same on both sides. */}
          <a href={TERMS_URL} className={`text-accent max-sm:justify-center ${TAP_LINK}`}>
            Terms
          </a>
          {' · '}
          <a href={CONTACT_URL} className={`text-accent ${TAP_LINK}`}>
            Contact
          </a>
        </p>
      </footer>

      {!home && <ToolSearch />}
    </div>
  )
}
