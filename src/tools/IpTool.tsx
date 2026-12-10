import { useEffect, useState } from 'react'
import { Button } from '../components/Button'
import { CopyButton } from '../components/CopyButton'
import type { Family } from '../lib/ip'
import { explain, IP_ENDPOINTS, lookup, type Lookup } from '../lib/myip'

type Answers = Record<Family, Lookup | null>
const FAMILIES: Family[] = [4, 6]

/** Whether the browser says it has a connection. "Online" can be wrong (a
 * network without a way out), so a request may still fail; "offline" is
 * reliable, and then nothing is asked at all. */
function useOnline(): boolean {
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    addEventListener('online', on)
    addEventListener('offline', off)
    return () => {
      removeEventListener('online', on)
      removeEventListener('offline', off)
    }
  }, [])
  return online
}

export function IpTool() {
  // null while the answer is on its way.
  const [answers, setAnswers] = useState<Answers>({ 4: null, 6: null })
  const [round, setRound] = useState(0)
  const online = useOnline()

  // Asked when the page opens, on "Check again", and when a connection
  // comes back.
  useEffect(() => {
    if (!online) return
    let current = true
    for (const family of FAMILIES) {
      void lookup(family).then((answer) => {
        if (current) setAnswers((before) => ({ ...before, [family]: answer }))
      })
    }
    return () => {
      current = false
    }
  }, [round, online])

  function again() {
    setAnswers({ 4: null, 6: null })
    setRound((n) => n + 1)
  }

  // The answers from before the connection was lost may no longer be true.
  useEffect(() => {
    addEventListener('online', again)
    return () => removeEventListener('online', again)
  }, [])

  const waiting = answers[4] === null || answers[6] === null

  if (!online) {
    return (
      <>
        <section role="status" className="max-w-2xl rounded-lg border border-notice bg-surface p-4">
          <h2 className="mt-0 mb-2 text-base font-semibold text-notice">You are offline</h2>
          <p className="m-0 text-text-muted">
            This tool needs a connection: your public address is only visible from outside, so it has to ask this
            site’s server. Nothing was asked. The addresses appear here as soon as you are connected again. The other
            tools work without a connection.
          </p>
        </section>
      </>
    )
  }

  return (
    <>
      <div className="grid gap-4 md:grid-cols-2">
        {FAMILIES.map((family) => {
          const mine = answers[family]
          const other = answers[family === 4 ? 6 : 4]
          return (
            <section key={family} className="rounded-lg border border-border bg-surface p-4" aria-live="polite">
              <h2 className="mt-0 mb-2 text-sm font-semibold tracking-wide text-text-muted uppercase">IPv{family}</h2>
              {mine === null || (mine.state !== 'found' && other === null) ? (
                <p className="m-0 min-h-14 text-text-muted">Asking…</p>
              ) : mine.state === 'found' ? (
                <>
                  <p className="m-0 font-mono text-lg font-semibold break-all sm:text-xl">{mine.address}</p>
                  <div className="mt-3">
                    <CopyButton text={mine.address} />
                  </div>
                </>
              ) : (
                <p className={`m-0 min-h-14 ${mine.state === 'wrong' ? 'text-danger' : 'text-text-muted'}`}>
                  {explain(family, mine, other ?? mine)}
                </p>
              )}
            </section>
          )
        })}
      </div>

      <div className="mt-4">
        <Button onClick={again} disabled={waiting}>
          Check again
        </Button>
      </div>

      <section className="mt-8 max-w-2xl rounded-lg border border-border p-4 text-sm">
        <h2 className="mt-0 mb-2 text-base font-semibold">This tool asks a server</h2>
        <p className="mt-0 mb-2 text-text-muted">
          The tools here work without the network unless they are marked. This one cannot: your public address is only visible from
          outside. Opening this page made two requests, one to each of these addresses of this site, and each answered
          with the address it was asked from:
        </p>
        <ul className="m-0 list-none p-0 font-mono text-[13px] break-all">
          {FAMILIES.map((family) => (
            <li key={family}>{IP_ENDPOINTS[family]}</li>
          ))}
        </ul>
        <p className="mt-2 mb-0 text-text-muted">
          The requests carry no cookies and nothing you typed. Like every request to this site, they appear in the web
          server’s access log (address, time, path), which is kept to protect the server. Any web server you visit sees
          this address; here it is sent back to you and used for nothing else.
        </p>
      </section>

      <section className="mt-6 max-w-2xl text-sm">
        <h2 className="mt-0 mb-2 text-base font-semibold">From a terminal</h2>
        <div className="grid gap-2">
          {FAMILIES.map((family) => {
            const command = `curl ${IP_ENDPOINTS[family]}`
            return (
              <div key={family} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface px-3 py-2">
                <code className="font-mono text-[13px] break-all">{command}</code>
                <CopyButton text={command} />
              </div>
            )
          })}
        </div>
      </section>
    </>
  )
}
