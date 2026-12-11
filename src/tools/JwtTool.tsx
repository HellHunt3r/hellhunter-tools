import { useState } from 'react'
import { Button } from '../components/Button'
import { CopyButton } from '../components/CopyButton'
import { Explanation } from '../components/Explanation'
import { TextBox } from '../components/TextBox'
import { decodeJwt, exampleToken, relativeTime, type JwtStatus } from '../lib/jwt'

const STATUS: Record<JwtStatus, { label: string; look: string; note: string }> = {
  expired: { label: 'Expired', look: 'border-danger text-danger', note: 'The expiry time (exp) has passed.' },
  notYet: { label: 'Not valid yet', look: 'border-danger text-danger', note: 'The start time (nbf) is still ahead.' },
  valid: { label: 'Within its time', look: 'border-ok text-ok', note: 'Not expired, going by its time claims.' },
  noExpiry: { label: 'No expiry', look: 'border-border text-text-muted', note: 'The token has no expiry time (exp).' },
}

const LOCAL = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'long' })
const UTC = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'long', timeZone: 'UTC' })

export function JwtTool() {
  const [token, setToken] = useState('')
  // The time the token was read at, so "expired 3 hours ago" and the mark agree.
  const [now, setNow] = useState(() => Date.now())

  function read(next: string) {
    setToken(next)
    setNow(Date.now())
  }

  const result = token.trim() === '' ? null : decodeJwt(token, now)
  const jwt = result?.ok ? result.value : null
  // Both boxes are as tall as the payload needs, so their buttons line up.
  const rows = jwt ? Math.min(20, Math.max(6, jwt.payload.split('\n').length)) : 6

  return (
    <>
      <TextBox
        label="Token"
        value={token}
        onChange={read}
        error={result && !result.ok ? result.error : undefined}
        rows={6}
        placeholder="Paste a JWT: header.payload.signature"
        actions={
          <>
            <Button onClick={() => read(exampleToken())}>Show an example</Button>
            <Button onClick={() => read('')} disabled={token === ''}>
              Clear
            </Button>
          </>
        }
      />

      {!jwt && <p className="mt-6 mb-0 text-sm text-text-muted">The header, the payload and its times appear here.</p>}

      {jwt && (
        <>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <span className={`rounded-full border px-3 py-1 text-sm font-semibold ${STATUS[jwt.status].look}`}>
              {STATUS[jwt.status].label}
            </span>
            <span className="text-sm text-text-muted">{STATUS[jwt.status].note}</span>
          </div>
          <p className="mt-3 mb-0 max-w-2xl text-sm">
            <strong>The signature is not checked.</strong>{' '}
            <span className="text-text-muted">
              This page only reads the token. Whether it is genuine can only be told with the key
              {jwt.algorithm ? ` (algorithm ${jwt.algorithm})` : ''}
              {jwt.signature === '' ? '; this token has no signature at all' : ''}.
            </span>
          </p>

          <div className="mt-6 grid gap-4 md:grid-cols-2">
            <TextBox label="Header" value={jwt.header} rows={rows} actions={<CopyButton text={jwt.header} />} />
            <TextBox
              label="Payload"
              value={jwt.payload}
              rows={rows}
              actions={<CopyButton text={jwt.payload} />}
            />
          </div>

          {jwt.times.length > 0 && (
            <section className="mt-6">
              <h2 className="mt-0 mb-3 text-sm font-semibold tracking-wide text-text-muted uppercase">Times</h2>
              <dl className="m-0 grid gap-3">
                {jwt.times.map((t) => (
                  <div key={t.claim} className="rounded-lg border border-border bg-surface p-3">
                    <dt className="text-sm text-text-muted">
                      {t.label} <code>({t.claim})</code>
                    </dt>
                    {t.time === null ? (
                      <dd className="m-0 mt-1 text-danger">Not a time: the value must be seconds since 1970.</dd>
                    ) : (
                      <dd className="m-0 mt-1">
                        <span className="font-semibold">{LOCAL.format(t.time)}</span>
                        <span className="text-text-muted"> · {relativeTime(t.time, now)}</span>
                        <span className="block text-sm text-text-muted">{UTC.format(t.time)}</span>
                      </dd>
                    )}
                  </div>
                ))}
              </dl>
            </section>
          )}
        </>
      )}

      <Explanation lead="A JWT is a credential: whoever has it can use it until it expires.">
        <p>
          The header and payload of a JWT are only encoded, not encrypted, so anyone who holds the token can read them.
        </p>
      </Explanation>
    </>
  )
}
