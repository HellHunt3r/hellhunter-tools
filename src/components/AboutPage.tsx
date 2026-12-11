import type { ReactNode } from 'react'
import { ABOUT_TITLE, PRIVACY_PATH } from '../lib/routes'
import { TOOLS } from '../lib/tools'
import { BackLink } from './BackLink'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-10 max-w-2xl">
      <h2 className="mt-0 mb-3 text-xl font-semibold">{title}</h2>
      {children}
    </section>
  )
}

/** The drawings on the fun-fact tiles: plain line icons, drawn here so that
 * nothing comes from another host. Each entry is the inside of a 24 by 24
 * SVG. */
const ICONS = {
  code: (
    <>
      <path d="M8 6l-6 6 6 6" />
      <path d="M16 6l6 6-6 6" />
    </>
  ),
  coffee: (
    <>
      <path d="M4 10h13v4a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z" />
      <path d="M17 11h1.5a2.5 2.5 0 0 1 0 5H16.6" />
      <path d="M8 3v3" />
      <path d="M12 3v3" />
    </>
  ),
  flame: <path d="M12 3c1 3.5 5 5.5 5 10.5a5 5 0 0 1-10 0c0-2 .8-3.3 2-4.5c.2 1.6 1 2.6 2 3c.3-3-.7-5.5 1-9z" />,
  tools: (
    <>
      <rect x="4" y="4" width="6.5" height="6.5" rx="1" />
      <rect x="13.5" y="4" width="6.5" height="6.5" rx="1" />
      <rect x="4" y="13.5" width="6.5" height="6.5" rx="1" />
      <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1" />
    </>
  ),
  check: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M8 12.5l3 3 5-6" />
    </>
  ),
  eyeOff: (
    <>
      <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
      <path d="M4 4l16 16" />
    </>
  ),
} satisfies Record<string, ReactNode>

/** The fun facts. They are written by hand and meant to be read with a
 * smile: each has a true root, but they are rounded, and the coffees and the
 * tokens are guesses. Only the number of tools is counted. */
const FACTS: { value: string; label: string; icon: keyof typeof ICONS }[] = [
  { value: '10,000+', label: 'lines of code', icon: 'code' },
  { value: '30+', label: 'coffees drunk while programming', icon: 'coffee' },
  { value: '1B+', label: 'AI tokens burnt', icon: 'flame' },
  { value: String(TOOLS.filter((t) => t.ready).length), label: 'tools, each doing one job', icon: 'tools' },
  { value: '380+', label: 'tests', icon: 'check' },
  { value: '0', label: 'trackers, cookies and adverts', icon: 'eyeOff' },
]

/** Why the site exists, that nobody earns money with it, and a few numbers. */
export function AboutPage() {
  return (
    <>
      <BackLink />
      <h1 className="mt-0 mb-2 text-3xl font-semibold">{ABOUT_TITLE}</h1>
      <p className="mt-0 mb-0 max-w-2xl text-text-muted">
        Why these tools exist, who is behind them, and a few numbers that are best not taken too seriously.
      </p>

      <Section title="Why this site exists">
        <p className="mt-0 mb-3">
          I kept landing on tool sites that wrap a ten-line job in adverts, cookie banners and trackers, and that give
          you no way to tell whether the password or token you just pasted went to a server. I wanted the opposite:
          small tools that do one job, run in the browser, and let you check that for yourself. The{' '}
          <a href={PRIVACY_PATH} className="text-accent">
            privacy page
          </a>{' '}
          has the steps.
        </p>
        <p className="m-0">
          It is also an experiment in building with an AI assistant. Most of the code is written that way; every change
          is reviewed by a human, covered by tests and tried in a browser before it goes live.
        </p>
      </Section>

      <Section title="A personal, non-commercial project">
        <p className="m-0">
          This is a hobby project, run by one person in their spare time. There are no adverts, no paid tier, no
          sponsors and nothing for sale, and it earns no money. The source is open under the MIT licence. Use it as you
          like; it comes without any guarantee.
        </p>
      </Section>

      <Section title="Fun facts">
        <dl className="m-0 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {FACTS.map((fact) => (
            <div key={fact.label} className="flex flex-col rounded-lg border border-border bg-surface p-4">
              <svg
                viewBox="0 0 24 24"
                width={24}
                height={24}
                fill="none"
                stroke="currentColor"
                strokeWidth={1.75}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="mb-3 text-text-muted"
              >
                {ICONS[fact.icon]}
              </svg>
              <dt className="order-last mt-1 text-sm text-text-muted">{fact.label}</dt>
              <dd className="m-0 text-2xl font-semibold text-accent">{fact.value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 mb-0 text-sm text-text-muted">
          Numbers are rounded, and some are more honest than others.
        </p>
      </Section>
    </>
  )
}
