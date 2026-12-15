import { useEffect, type ReactNode } from 'react'
import { BUILD_COMMIT, CONTACT_URL, PRIVACY_POLICY_URL, REPO_URL, SERVER_LOGS_URL, TERMS_URL } from '../lib/build'
import { POLICY, WORKER_POLICY } from '../lib/policy'
import { PRIVACY_TITLE } from '../lib/routes'
import { serverTools } from '../lib/tools'
import { BackLink } from './BackLink'
import { Command } from './Command'
import { TAP_LINK } from './styles'

/** The parts of the page, in order. The contents list under the title and
 * the headings are both made from this, so a link always has its heading.
 * An id is part of an address somebody may have kept: do not rename one. */
const CHECKS = {
  sent: 'Nothing you enter is sent',
  policy: 'The browser would refuse it anyway',
  storage: 'No cookies, and nothing of yours stored in your browser',
  'third-parties': 'No third parties',
  'server-tools': 'Tools that ask a server are marked, and ask nothing else',
  source: 'The site runs the published source',
} as const
const SECTIONS = {
  promises: 'What the site promises',
  checks: 'What you can check yourself',
  server: 'What you cannot check: the server',
} as const

function Contents() {
  const link = `text-accent ${TAP_LINK}`
  return (
    <nav aria-label="On this page" className="mt-6 max-w-2xl text-sm">
      <ul className="m-0 list-none p-0 sm:space-y-1">
        {Object.entries(SECTIONS).map(([id, title]) => (
          <li key={id}>
            <a href={`#${id}`} className={link}>
              {title}
            </a>
            {id === 'checks' && (
              <ul className="m-0 list-none p-0 pl-5 sm:mt-1 sm:space-y-1">
                {Object.entries(CHECKS).map(([check, claim]) => (
                  <li key={check}>
                    <a href={`#${check}`} className={link}>
                      {claim}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </nav>
  )
}

function Section({ id, children }: { id: keyof typeof SECTIONS; children: ReactNode }) {
  return (
    <section className="mt-10 max-w-2xl">
      <h2 id={id} className="mt-0 mb-3 text-xl font-semibold">
        {SECTIONS[id]}
      </h2>
      {children}
    </section>
  )
}

/** One promise with the steps that test it. */
function Check({ id, children }: { id: keyof typeof CHECKS; children: ReactNode }) {
  return (
    <div id={id} className="mt-4 rounded-lg border border-border bg-surface p-4">
      <h3 className="mt-0 mb-2 text-base font-semibold">{CHECKS[id]}</h3>
      <div className="flex flex-col gap-2 text-sm text-text-muted">{children}</div>
    </div>
  )
}

function Steps({ children }: { children: ReactNode }) {
  return <ol className="m-0 list-decimal space-y-1 pl-5">{children}</ol>
}

/** What the site promises, how a visitor can test each promise, and what
 * cannot be tested from outside. What the server logs and for how long is
 * not said here a second time: the privacy policy on hellhunter.dev says
 * it, and this page links there. The README makes the same promises; the
 * policy list comes from src/lib/policy.ts, which a test compares with the
 * web server's configuration. */
export function PrivacyPage() {
  // This site's own address, read at run time: the commands below are then
  // right wherever the site is served from.
  const origin = window.location.origin
  const asking = serverTools()

  // A link to a part of this page (/privacy#source): the browser looks for
  // the part before the page is drawn and finds nothing, so go there now.
  useEffect(() => {
    const id = window.location.hash.slice(1)
    if (id) document.getElementById(id)?.scrollIntoView()
  }, [])

  return (
    <>
      <BackLink />
      <h1 className="mt-0 mb-2 text-3xl font-semibold">{PRIVACY_TITLE}</h1>
      <p className="mt-0 mb-0 max-w-2xl text-text-muted">
        The point of this site is that you do not have to trust it. This page says what the site does and does not do,
        and how to check each point yourself. Where you cannot check, it says so.
      </p>

      <Contents />

      <Section id="promises">
        <ul className="m-0 list-disc space-y-1 pl-5">
          <li>
            What you type, paste or drop into a tool is not sent anywhere. The only tools that send anything are the
            ones marked “Asks a server”, and each says what it sends.
          </li>
          <li>
            No adverts, no tracking, no analytics, no cookies. Nothing you enter is stored. Your browser keeps a copy
            of the site’s own files, so that the tools open without a connection, and nothing else.
          </li>
          <li>Every file comes from this site. No fonts, scripts or images from other hosts.</li>
          <li>A tool that has to ask this site’s server is marked before you open it. No tool asks any other server.</li>
          <li>The source is open, and the site says which version of it is running.</li>
        </ul>
      </Section>

      <Section id="checks">
        <p className="mt-0 mb-0 text-sm text-text-muted">
          Most checks use the developer tools of your browser: press F12, or Ctrl+Shift+I, or Option+Command+I on a Mac.
          The commands are for a terminal.
        </p>

        <Check id="sent">
          <Steps>
            <li>Open the developer tools and choose the Network tab.</li>
            <li>
              Open a tool, for example{' '}
              <a href="/hash" className="text-accent">
                Hashes
              </a>
              . The list shows the page and its files being loaded.
            </li>
            <li>Type, paste, press the buttons. No request appears.</li>
          </Steps>
          <p className="m-0">
            A stricter test: once a tool’s page has loaded, switch the Network tab to “Offline”, or disconnect from the
            network. The tool keeps working. After a first visit you can go further and open the site without a connection:
            your browser has kept a copy of every file of the site, and every tool opens and works except the ones
            marked “Asks a server”, which say that they need a connection.
          </p>
        </Check>

        <Check id="policy">
          <p className="m-0">
            Every answer of this site carries a Content Security Policy, a list of what the browser lets the pages do.
            It binds the site’s own code: a tool could not send your input out even if it tried.
          </p>
          <Steps>
            <li>
              In the Network tab, reload the page, select the first line and read the response header{' '}
              <code>Content-Security-Policy</code>. Or ask for it from a terminal:
            </li>
          </Steps>
          <Command inset>{`curl -sI ${origin}/ | grep -i content-security-policy`}</Command>
          <Steps>
            <li value={2}>Compare it with this list.</li>
          </Steps>
          <dl className="m-0 rounded-md border border-border bg-bg px-3">
            {POLICY.map((directive) => (
              <div key={directive.name} className="border-b border-border py-2 last:border-b-0">
                <dt className="font-mono text-[13px] break-words text-text">
                  {directive.name} {directive.value}
                </dt>
                <dd className="m-0 mt-0.5">{directive.meaning}</dd>
              </div>
            ))}
          </dl>
          <Steps>
            <li value={3}>
              Try to break it. In the Console tab of the developer tools, on any page of this site, enter the line below.
              The browser refuses the request and names the policy as the reason.
            </li>
          </Steps>
          <Command inset>{`fetch('/')`}</Command>
          <p className="m-0">
            One file has a policy of its own: <code>/sw.js</code>, the background code that keeps the site’s files for
            use without a connection. A browser binds such code by the policy sent with its own file, and to fetch
            the site’s files it must be allowed to ask this site. It is allowed nothing else. It answers requests for
            the site’s files and never sees what you enter into a tool.
          </p>
          <Command inset>{`curl -sI ${origin}/sw.js | grep -i content-security-policy`}</Command>
          <dl className="m-0 rounded-md border border-border bg-bg px-3">
            {WORKER_POLICY.map((directive) => (
              <div key={directive.name} className="border-b border-border py-2 last:border-b-0">
                <dt className="font-mono text-[13px] break-words text-text">
                  {directive.name} {directive.value}
                </dt>
                <dd className="m-0 mt-0.5">{directive.meaning}</dd>
              </div>
            ))}
          </dl>
          <p className="m-0">
            What a policy cannot stop is a plain link to another site. The only links that leave this site go to its
            source code and to the{' '}
            <a href={PRIVACY_POLICY_URL} className="text-accent">
              privacy policy
            </a>
            , the{' '}
            <a href={TERMS_URL} className="text-accent">
              terms
            </a>{' '}
            and the{' '}
            <a href={CONTACT_URL} className="text-accent">
              contact page
            </a>{' '}
            on hellhunter.dev, and none of them carries anything you entered.
          </p>
        </Check>

        <Check id="storage">
          <Steps>
            <li>
              In the developer tools, open the Application tab (Chrome, Edge) or the Storage tab (Firefox, Safari).
            </li>
            <li>Cookies, local storage, session storage and IndexedDB are empty for this site.</li>
            <li>
              Cache storage holds one entry for this site, named <code>tools-</code> and the commit the site was built
              from. Open it: it lists the start page and the files under <code>/assets/</code>, the same ones the
              Network tab shows, and nothing else.
            </li>
            <li>
              In the Network tab, no answer has a <code>Set-Cookie</code> header.
            </li>
          </Steps>
          <p className="m-0">
            That entry is what lets the site open without a connection. It is written by the background code in{' '}
            <code>/sw.js</code>, which is listed under “Service workers” in the same tab; you can remove both there, or
            with your browser’s “Clear site data”, and the site works as before. A new version of the site replaces
            the entry.
          </p>
          <p className="m-0">
            The Clock keeps what you choose in the address, after the “#”: that part is not storage, and a browser does
            not send it to a server. If you let its timer notify you, your browser remembers that you allowed it, in
            its own settings for this site, where you can take it back.
          </p>
        </Check>

        <Check id="third-parties">
          <Steps>
            <li>In the Network tab, reload a page and look at the domain of each line.</li>
            <li>
              Every line is this site. A tool marked “Asks a server” makes requests of its own, described below, and
              their addresses belong to this site too.
            </li>
          </Steps>
          <p className="m-0">
            If you follow a link to the source code, or to the privacy policy, the terms or the contact page on hellhunter.dev,
            the site it leads to sees your request, as with any link. It is not told which page you came from: this site
            sends the header <code>Referrer-Policy: no-referrer</code>, which you can read next to the policy above.
          </p>
        </Check>

        <Check id="server-tools">
          <p className="m-0">
            A few things cannot be worked out in a browser alone. A tool that has to ask this site’s server carries the
            mark “Asks a server” on the start page, before you open it, and again on its own page.{' '}
            {asking.length === 0
              ? 'At the moment no tool does.'
              : asking.length === 1
                ? 'At the moment one tool does:'
                : `At the moment ${asking.length} tools do:`}
          </p>
          {asking.map((tool) => (
            <div key={tool.slug} className="rounded-md border border-border bg-bg p-3">
              <p className="m-0">
                <a href={`/${tool.slug}`} className="font-semibold text-accent">
                  {tool.name}
                </a>
                . {tool.asksServer!.why} {tool.asksServer!.sends}
              </p>
              <ul className="m-0 mt-2 list-none p-0 font-mono text-[13px] break-all text-text">
                {tool.asksServer!.endpoints.map((endpoint) => (
                  <li key={endpoint}>{endpoint}</li>
                ))}
              </ul>
            </div>
          ))}
          <Steps>
            <li>Open a marked tool with the Network tab open, and use it.</li>
            <li>Requests go to the addresses listed for it here, and to no other.</li>
            <li>Select a request and compare what it carries, and what comes back, with what is said here.</li>
            <li>
              The addresses in this list are the same as in the <code>connect-src</code> entry of the policy above. The
              browser allows no others, so a tool without the mark cannot ask anything.
            </li>
          </Steps>
        </Check>

        <Check id="source">
          <p className="m-0">
            The foot of every page names the commit the site was built from
            {BUILD_COMMIT && (
              <>
                , at the moment <code className="break-all">{BUILD_COMMIT}</code>
              </>
            )}
            . The same source gives the same files, byte for byte, so you can build it and compare.
          </p>
          <Steps>
            <li>
              Get the{' '}
              <a href={REPO_URL} className="text-accent">
                source
              </a>{' '}
              and build that commit. This needs Git and Node.js.
            </li>
          </Steps>
          <Command inset>
            {[
              `git clone ${REPO_URL}`,
              'cd tools',
              `git checkout ${BUILD_COMMIT || '<commit>'}`,
              'npm ci',
              'npm run build',
              'sha256sum dist/index.html dist/sw.js dist/assets/*',
            ].join('\n')}
          </Command>
          <Steps>
            <li value={2}>
              Compare with what the site serves. The names of the files under <code>/assets/</code> are in the page
              source and in the Network tab.
            </li>
          </Steps>
          <Command inset>
            {[
              `curl -s ${origin}/ | sha256sum`,
              `curl -s ${origin}/sw.js | sha256sum`,
              `curl -s ${origin}/assets/<file> | sha256sum`,
            ].join('\n')}
          </Command>
        </Check>
      </Section>

      <Section id="server">
        <div className="flex flex-col gap-3 text-sm text-text-muted">
          <p className="m-0">
            Like any web server, the one in front of this site keeps a log of the requests it gets. The log is kept to
            protect the server. It is not used for statistics or profiles.
          </p>
          <p className="m-0">
            What it holds for each request, and after how many days it is deleted, is in the{' '}
            <a href={SERVER_LOGS_URL} className="text-accent">
              privacy policy on hellhunter.dev
            </a>
            , which is valid for this site too. Your rights and the way to reach the operator are there as well.
          </p>
          <p className="m-0">
            You cannot look into a server from outside, so this part you have to take on trust. What you can check is
            how little reaches it: the log cannot contain what you enter into a tool, because that is never sent.
          </p>
        </div>
      </Section>
    </>
  )
}
