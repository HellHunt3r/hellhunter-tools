import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '../components/Button'
import { Checkbox } from '../components/Checkbox'
import { Explanation } from '../components/Explanation'
import { useFocusOnFinePointer } from '../components/hooks'
import { fieldClass } from '../components/styles'
import { StatusLine } from '../components/StatusLine'
import { TextBox } from '../components/TextBox'
import { FLAGS, MOST, pieces, type Flag, type Found } from '../lib/regex'
import type { RegexReply, RegexRequest } from '../lib/regex.worker'

const EXAMPLE = {
  pattern: '^(?<date>\\d{4}-\\d{2}-\\d{2}) (?<level>[A-Z]+) (.*)$',
  flags: ['g', 'm'] as Flag[],
  text: `2026-12-09 INFO service started on port 8080
2026-12-09 WARN disk usage at 91%
not a log line
2026-12-10 ERROR connection to db-1 lost`,
}

const FLAG_NAMES: Record<Flag, string> = {
  g: 'g: all matches',
  i: 'i: ignore case',
  m: 'm: ^ and $ at every line',
  s: 's: dot matches line breaks',
  u: 'u: Unicode',
  y: 'y: sticky',
}

/** How long typing must pause before the expression is run. */
const PAUSE_MS = 150
/** A run that takes longer than this is ended. */
const LIMIT_MS = 2000
const TOO_LONG =
  'This expression took too long on this text and was stopped. Nested repeats such as (a+)+ are the usual cause.'

/** The marked text and the list show only so much; the count is of all. */
const SHOWN_CHARS = 100_000
const LISTED = 100

/** Neighbouring matches take turns, so that two that touch can be told apart. */
const MARKS = ['bg-accent/30', 'bg-notice/30']

export function RegexTool() {
  const mainField = useFocusOnFinePointer<HTMLInputElement>()
  const [pattern, setPattern] = useState('')
  const [flags, setFlags] = useState<Flag[]>(['g'])
  const [text, setText] = useState('')
  // The result, with the text it was found in: the marks must not be laid
  // over a text that has changed since.
  const [result, setResult] = useState<{ found: Found; text: string } | null>(null)
  const [working, setWorking] = useState(false)

  const worker = useRef<Worker | null>(null)
  const busy = useRef(false)
  const lastId = useRef(0)
  const limit = useRef<ReturnType<typeof setTimeout>>(undefined)
  /** The text of the run that is going or was last finished. */
  const sent = useRef('')

  function stopWorker() {
    clearTimeout(limit.current)
    worker.current?.terminate()
    worker.current = null
    busy.current = false
  }
  // Leaving the page ends a run that is still going.
  useEffect(() => stopWorker, [])

  const flagText = FLAGS.filter((f) => flags.includes(f)).join('')

  useEffect(() => {
    const id = ++lastId.current
    if (pattern === '') {
      stopWorker()
      return
    }
    const timer = setTimeout(() => {
      // A run for input that has changed since is of no use: end it.
      if (busy.current) stopWorker()
      if (!worker.current) {
        // Built by Vite as a file of this site; the policy allows no other source.
        const next = new Worker(new URL('../lib/regex.worker.ts', import.meta.url), { type: 'module' })
        next.onmessage = (event: MessageEvent<RegexReply>) => {
          const reply = event.data
          if ('started' in reply) {
            // Only now does the clock run: loading the worker does not count.
            limit.current = setTimeout(() => {
              stopWorker()
              if (reply.id !== lastId.current) return
              setResult({ found: { ok: false, error: TOO_LONG }, text: sent.current })
              setWorking(false)
            }, LIMIT_MS)
            return
          }
          clearTimeout(limit.current)
          busy.current = false
          if (reply.id !== lastId.current) return
          setResult({ found: reply.result, text: sent.current })
          setWorking(false)
        }
        next.onerror = () => {
          stopWorker()
          setResult({ found: { ok: false, error: 'The page could not start its background code.' }, text: sent.current })
          setWorking(false)
        }
        worker.current = next
      }
      busy.current = true
      setWorking(true)
      sent.current = text
      worker.current.postMessage({ id, pattern, flags: flagText, text } satisfies RegexRequest)
    }, PAUSE_MS)
    return () => clearTimeout(timer)
  }, [pattern, flagText, text])

  const shown = pattern === '' ? null : result
  const found = shown?.found.ok ? shown.found : null
  const error = shown && !shown.found.ok ? shown.found.error : ''

  const marked = useMemo(() => {
    if (!shown?.found.ok) return []
    const visible = shown.text.slice(0, SHOWN_CHARS)
    return pieces(visible, shown.found.matches.filter((m) => m.end <= visible.length))
  }, [shown])

  function toggle(flag: Flag, on: boolean) {
    setFlags((now) => (on ? [...now, flag] : now.filter((f) => f !== flag)))
  }

  const count = found
    ? found.more
      ? `More than ${MOST} matches; the first ${MOST} are shown`
      : found.matches.length === 0
        ? 'No match'
        : found.matches.length === 1
          ? '1 match'
          : `${found.matches.length} matches`
    : ''

  return (
    <>
      <label htmlFor="pattern" className="mb-1.5 block text-sm text-text-muted">
        Regular expression, without the slashes
      </label>
      <input
        id="pattern"
        type="text"
        value={pattern}
        onChange={(e) => setPattern(e.target.value)}
        placeholder="For example a date: \d{4}-\d{2}-\d{2}"
        spellCheck={false}
        autoCorrect="off"
        autoCapitalize="off"
        autoComplete="off"
        ref={mainField}
        aria-invalid={error ? true : undefined}
        className={`block w-full ${fieldClass({ mono: true, error: Boolean(error) })}`}
      />
      <StatusLine error={error} />

      <fieldset className="m-0 mt-2 border-0 p-0">
        <legend className="mb-2 p-0 text-sm text-text-muted">Flags</legend>
        {/* Three by two on a wide screen, so that no flag stands alone in a row. */}
        <div className="grid w-fit max-w-full gap-x-8 gap-y-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {FLAGS.map((flag) => (
            <Checkbox
              key={flag}
              label={FLAG_NAMES[flag]}
              checked={flags.includes(flag)}
              onChange={(on) => toggle(flag, on)}
            />
          ))}
        </div>
      </fieldset>

      <div className="mt-5">
        <TextBox
          label="Test text"
          value={text}
          onChange={setText}
          rows={8}
          wrap={false}
          placeholder="Paste the text to search"
          actions={
            <>
              <Button
                onClick={() => {
                  setPattern(EXAMPLE.pattern)
                  setFlags(EXAMPLE.flags)
                  setText(EXAMPLE.text)
                }}
              >
                Show an example
              </Button>
              <Button
                onClick={() => {
                  setPattern('')
                  setText('')
                }}
                disabled={pattern === '' && text === ''}
              >
                Clear
              </Button>
            </>
          }
        />
      </div>

      <p role="status" className="mt-5 mb-0 min-h-5 text-sm text-text-muted">
        {working && pattern !== '' ? 'Working…' : count || 'Matches appear here.'}
      </p>

      {found && found.matches.length > 0 && shown && (
        <>
          <h2 className="mt-4 mb-1.5 text-sm font-normal text-text-muted">
            Matches in the text
            {shown.text.length > SHOWN_CHARS && ' (the beginning of the text)'}
          </h2>
          <pre className="m-0 max-h-96 overflow-auto rounded-lg border border-border bg-surface p-3 font-mono text-[13px] whitespace-pre-wrap break-all text-text sm:text-sm">
            {marked.map((piece, i) =>
              piece.match === null ? (
                piece.text
              ) : (
                <mark
                  key={i}
                  className={`rounded-sm text-text ${MARKS[piece.match % 2]} ${
                    piece.text === '' ? 'border-l-2 border-accent' : ''
                  }`}
                >
                  {piece.text}
                </mark>
              ),
            )}
          </pre>

          <h2 className="mt-5 mb-1.5 text-sm font-normal text-text-muted">
            Matches and groups
            {found.matches.length > LISTED && ` (the first ${LISTED})`}
          </h2>
          <ol className="m-0 flex list-none flex-col gap-2 p-0">
            {found.matches.slice(0, LISTED).map((match, i) => (
              <li key={i} className="rounded-lg border border-border bg-surface p-3 text-sm">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="text-text-muted">
                    {i + 1}, at {match.start}
                    {match.end > match.start ? ` to ${match.end}` : ''}
                  </span>
                  <Value text={shown.text.slice(match.start, match.end)} />
                </div>
                {match.groups.length > 0 && (
                  <dl className="m-0 mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                    {match.groups.map((group) => (
                      <div key={group.number} className="contents">
                        <dt className="text-text-muted">
                          Group {group.number}
                          {group.name !== undefined && (
                            <>
                              {' '}
                              <span className="font-mono text-text">{group.name}</span>
                            </>
                          )}
                        </dt>
                        <dd className="m-0 min-w-0">
                          {group.value === null ? (
                            <span className="text-text-muted">took no part</span>
                          ) : (
                            <Value text={group.value} />
                          )}
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
              </li>
            ))}
          </ol>
        </>
      )}

      <Explanation lead="The expression is run by your browser’s own engine, so it follows the JavaScript rules.">
        <p className="m-0">
          Other languages
          differ in places: Python writes a named group as <code>(?P&lt;name&gt;…)</code>, and PCRE knows possessive
          repeats that JavaScript does not. Without the flag g only the first match is looked for. Positions count
          from 0 in the units JavaScript uses, so an emoji takes two.
        </p>
        <p className="m-0">
          An expression can take minutes or longer on an unlucky text. It runs in the background and is stopped after
          two seconds, so the page stays usable.
        </p>
      </Explanation>
    </>
  )
}

/** A matched text, shown so that an empty one and spaces at its ends are visible. */
function Value({ text }: { text: string }) {
  if (text === '') return <span className="text-text-muted">empty</span>
  return <code className="rounded-sm bg-surface-2 px-1 font-mono break-all whitespace-pre-wrap text-text">{text}</code>
}
