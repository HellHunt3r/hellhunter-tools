import { useState } from 'react'
import { Button } from '../components/Button'
import { CopyButton } from '../components/CopyButton'
import { Explanation } from '../components/Explanation'
import { Rows, type Shown } from '../components/Rows'
import { TextBox } from '../components/TextBox'
import { exampleUrl, parseUrl, type Param, type ParsedUrl } from '../lib/url'

/** The rows shown while there is no result, so the page says what it will
 * split a URL into. */
const NO_PARTS: Shown[] = ['Whole URL', 'Scheme', 'User name', 'Password', 'Host', 'Port', 'Path', 'Query', 'Fragment'].map(
  (label) => [label, null],
)

const part = (label: string, value: string): Shown => [label, value === '' ? null : value]

/** The parts in the order they stand in a URL. What a URL does not have
 * keeps its row, with a dash. The two warnings stand at the host, which is
 * what they are about. */
function partRows(url: ParsedUrl): Shown[] {
  const named = url.username !== '' || url.password !== ''
  const host: Shown = named
    ? ['Host', url.host, 'This is where the URL leads. What stands before the @ is a user name, not the site.', true]
    : part('Host', url.host)
  const unicode: Shown[] =
    url.hostUnicode === null
      ? []
      : [
          url.mixed.length > 0
            ? ['Host, in Unicode', url.hostUnicode, `Mixes alphabets: ${url.mixed.join('; ')}. It may be made to look like another name.`, true]
            : ['Host, in Unicode', url.hostUnicode],
        ]
  const port: Shown =
    url.port !== ''
      ? ['Port', url.port]
      : url.defaultPort !== null
        ? ['Port', url.defaultPort, `Not written: the usual port for ${url.scheme}.`]
        : ['Port', null]
  return [
    ['Whole URL', url.href],
    ['Scheme', url.scheme],
    part('User name', url.username),
    part('Password', url.password),
    host,
    ...unicode,
    port,
    part('Path', url.path),
    part('Query', url.query),
    part('Fragment', url.fragment),
  ]
}

/** The query parameters, decoded, each with its own Copy button for the
 * value. A value that is itself a URL can be read in its turn. */
function Params({ params, onRead }: { params: Param[]; onRead: (url: string) => void }) {
  return (
    <dl className="m-0 overflow-hidden rounded-lg border border-border">
      {params.map((param, index) => (
        <div
          key={index}
          className="grid grid-cols-[1fr_auto] items-center gap-x-4 border-b border-border bg-surface px-3 py-2 last:border-b-0 sm:grid-cols-[14rem_1fr_auto]"
        >
          <dt className="font-mono text-[13px] break-all text-text-muted sm:text-sm">{param.name}</dt>
          <dd className="col-start-1 m-0 font-mono text-[13px] break-all sm:col-start-2 sm:text-sm">
            {param.value === '' ? <span className="font-display text-sm text-text-muted">No value</span> : param.value}
            {param.broken && (
              <span className="block font-display text-sm break-normal text-danger">
                Not valid percent encoding, so it is shown as written.
              </span>
            )}
          </dd>
          <dd className="col-start-2 row-span-2 row-start-1 m-0 flex min-h-9.5 min-w-34 flex-col items-start justify-center gap-2 max-sm:min-h-11 sm:col-start-3 sm:row-span-1 sm:flex-row sm:items-center sm:justify-start">
            {param.value !== '' && <CopyButton text={param.value} />}
            {param.isUrl && <Button onClick={() => onRead(param.value)}>Parse this</Button>}
          </dd>
        </div>
      ))}
    </dl>
  )
}

export function UrlTool() {
  const [text, setText] = useState('')
  // The URLs left through "Parse this", the last one last, for the way back.
  const [outer, setOuter] = useState<string[]>([])

  function type(next: string) {
    setText(next)
    setOuter([])
  }

  function readInner(inner: string) {
    setOuter([...outer, text])
    setText(inner)
  }

  const result = text.trim() === '' ? null : parseUrl(text)
  const url = result?.ok ? result.value : null

  return (
    <>
      <TextBox
        label="URL"
        value={text}
        onChange={type}
        error={result && !result.ok ? result.error : undefined}
        note={
          url && !url.asWritten
            ? 'Shown as a browser reads it, which is not exactly as written.'
            : url
              ? undefined
              : 'Its parts appear below.'
        }
        rows={4}
        placeholder="Paste a URL, for example a long link from an email"
        actions={
          <>
            <Button onClick={() => type(exampleUrl())}>Show an example</Button>
            <Button onClick={() => type('')} disabled={text === ''}>
              Clear
            </Button>
            {outer.length > 0 && (
              <Button
                onClick={() => {
                  setText(outer[outer.length - 1])
                  setOuter(outer.slice(0, -1))
                }}
              >
                Back to the URL it came from
              </Button>
            )}
          </>
        }
      />

      <Rows rows={url ? partRows(url) : NO_PARTS} className="mt-4" />

      <section className="mt-6">
        <h2 className="mt-0 mb-1.5 text-sm font-normal text-text-muted">Query parameters</h2>
        {url && url.params.length > 0 ? (
          <Params
            params={url.params}
            onRead={readInner}
          />
        ) : (
          <p className="m-0 text-sm text-text-muted">
            {url ? 'This URL has no query parameters.' : 'The names and decoded values of the query string appear here.'}
          </p>
        )}
      </section>

      {/* Only for a fragment that holds parameters. It stands last, so
          nothing above it moves when it comes. */}
      {url && url.fragmentParams.length > 0 && (
        <section className="mt-6">
          <h2 className="mt-0 mb-1.5 text-sm font-normal text-text-muted">Fragment parameters</h2>
          <Params params={url.fragmentParams} onRead={readInner} />
        </section>
      )}

      <Explanation lead="A link can carry a token or a mark that follows you: read it before you pass it on or paste it into another site.">
        <p>
          The URL is split the way a browser splits it, so the host shown is the one a browser would ask. Nothing is
          opened or looked up, and nothing on this page is a link.
        </p>
        <p>
          The host is what follows the last @ before the path. A name in front of it, as in a link that starts with a
          well-known site and an @, is only a user name.
        </p>
        <p>
          A host name with letters outside a to z is sent in a form that starts with “xn--”. Both forms are shown,
          and a name that mixes alphabets is pointed out, because a Cyrillic letter can look exactly like a Latin one.
        </p>
        <p>
          In the query string, percent encoding is read as UTF-8 and a plus sign as a space, as forms write it. The
          query row above the parameters keeps the text as it is written.
        </p>
        <p>
          The fragment, after the #, is not sent to the server, but a script on the page it opens can read it. Sign-in
          links often carry a token there, so parameters in the fragment get a table of their own.
        </p>
      </Explanation>
    </>
  )
}
