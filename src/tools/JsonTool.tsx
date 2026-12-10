import { useEffect, useRef, useState } from 'react'
import { Button } from '../components/Button'
import { Choice } from '../components/Choice'
import { CopyButton } from '../components/CopyButton'
import { TextBox } from '../components/TextBox'
import type { Converted, Format, Indent, Target } from '../lib/convert'
import type { ConvertReply, ConvertRequest } from '../lib/convert.worker'

const EXAMPLE = `{"service":"api","replicas":3,"image":{"name":"registry.example/api","tag":"1.4.2"},
"ports":[8080,8443],"env":{"LOG_LEVEL":"info","FEATURE_X":"on"},"limits":{"cpu":0.50,"memory":"512Mi"},
"notes":"Paste your own JSON or YAML here.\\nNothing is sent anywhere."}`

const FROM: { value: Format | 'auto'; label: string }[] = [
  { value: 'auto', label: 'Detect' },
  { value: 'json', label: 'JSON' },
  { value: 'yaml', label: 'YAML' },
]
const TO: { value: Target; label: string }[] = [
  { value: 'json', label: 'JSON' },
  { value: 'json-min', label: 'JSON, minified' },
  { value: 'yaml', label: 'YAML' },
]
const INDENTS: { value: '2' | '4' | 'tab'; label: string }[] = [
  { value: '2', label: '2 spaces' },
  { value: '4', label: '4 spaces' },
  { value: 'tab', label: 'Tab' },
]
const NAMES: Record<Format, string> = { json: 'JSON', yaml: 'YAML' }

/** How long typing must pause before the text is read. */
const PAUSE_MS = 150

/** A browser lays out megabytes of text in a text box very slowly, and every
 * key press then takes a second. Above this size (in characters) a box
 * shows only the beginning; the whole text is still read, copied and
 * downloaded. */
const LARGE = 300_000
const SHOWN = 100_000

function beginning(text: string): string {
  if (text.length <= LARGE) return text
  const cut = text.lastIndexOf('\n', SHOWN)
  return text.slice(0, cut > 0 ? cut : SHOWN)
}

function size(text: string): string {
  return text.length < 1_000_000 ? `${Math.round(text.length / 1000)} kB` : `${(text.length / 1_000_000).toFixed(1)} MB`
}

/** Saves a text as a file. The link is made and used on the page; nothing
 * is sent anywhere. */
function download(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}

export function JsonTool() {
  const [input, setInput] = useState('')
  const [from, setFrom] = useState<Format | 'auto'>('auto')
  const [to, setTo] = useState<Target>('json')
  const [indent, setIndent] = useState<Indent>(2)
  const [result, setResult] = useState<Converted | null>(null)
  const [working, setWorking] = useState(false)

  const [fileError, setFileError] = useState<string>()
  const picker = useRef<HTMLInputElement>(null)

  const worker = useRef<Worker | null>(null)
  const busy = useRef(false)
  const lastId = useRef(0)

  function stopWorker() {
    worker.current?.terminate()
    worker.current = null
    busy.current = false
  }
  // Leaving the page ends a run that is still going.
  useEffect(() => stopWorker, [])

  const empty = input.trim() === ''
  // YAML allows no tabs for indenting.
  const usedIndent: Indent = to === 'yaml' && indent === 'tab' ? 2 : indent

  useEffect(() => {
    const id = ++lastId.current
    if (empty) {
      stopWorker()
      return
    }
    const timer = setTimeout(() => {
      // A run for text that has changed since is of no use: end it.
      if (busy.current) stopWorker()
      if (!worker.current) {
        // Built by Vite as a file of this site; the policy allows no other source.
        const next = new Worker(new URL('../lib/convert.worker.ts', import.meta.url), { type: 'module' })
        next.onmessage = (event: MessageEvent<ConvertReply>) => {
          busy.current = false
          if (event.data.id !== lastId.current) return
          setResult(event.data.result)
          setWorking(false)
        }
        next.onerror = () => {
          stopWorker()
          setResult({ ok: false, from: 'json', message: 'The text could not be read: the page could not start its background code.' })
          setWorking(false)
        }
        worker.current = next
      }
      busy.current = true
      setWorking(true)
      worker.current.postMessage({ id, input, from, to, indent: usedIndent } satisfies ConvertRequest)
    }, PAUSE_MS)
    return () => clearTimeout(timer)
  }, [input, from, to, usedIndent, empty])

  function change(text: string) {
    setInput(text)
    setFileError(undefined)
  }

  async function openFile(file: File | undefined) {
    if (!file) return
    try {
      change(await file.text())
    } catch {
      setFileError('The file could not be read. It may have been moved or changed; choose it again.')
    }
  }

  const large = input.length > LARGE
  const shown = empty ? null : result
  const output = shown?.ok ? shown.output : ''
  const largeOutput = output.length > LARGE
  const error =
    fileError ??
    (shown && !shown.ok
      ? `${NAMES[shown.from]}${shown.line ? `, line ${shown.line}, column ${shown.column}` : ''}: ${shown.message}`
      : undefined)
  const lines = (text: string) => Math.min(24, Math.max(12, text.split('\n', 25).length + 1))

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Choice legend="Read the input as" name="from" options={FROM} value={from} onChange={setFrom} />
        <Choice legend="Write" name="to" options={TO} value={to} onChange={setTo} />
      </div>
      {to !== 'json-min' && (
        <div className="mt-4 sm:max-w-sm">
          <Choice
            legend="Indent"
            name="indent"
            options={to === 'yaml' ? INDENTS.filter((i) => i.value !== 'tab') : INDENTS}
            value={String(usedIndent) as '2' | '4' | 'tab'}
            onChange={(value) => setIndent(value === 'tab' ? 'tab' : value === '4' ? 4 : 2)}
          />
        </div>
      )}

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <TextBox
          label={`${shown && from === 'auto' ? `Input, read as ${NAMES[shown.from]}` : 'Input'}${
            large ? ` (${size(input)}; the box shows the beginning and cannot be edited)` : ''
          }`}
          value={beginning(input)}
          onChange={large ? undefined : change}
          error={error}
          rows={lines(input)}
          wrap={false}
          placeholder="Paste JSON or YAML"
          actions={
            <>
              <Button onClick={() => picker.current?.click()}>Open a file</Button>
              <Button onClick={() => change(EXAMPLE)}>Show an example</Button>
              <Button onClick={() => change('')} disabled={input === ''}>
                Clear
              </Button>
              <input
                ref={picker}
                type="file"
                hidden
                onChange={(event) => {
                  void openFile(event.target.files?.[0])
                  // So that the same file can be chosen again.
                  event.target.value = ''
                }}
              />
            </>
          }
        />
        <div>
          <TextBox
            label={
              working
                ? 'Result (working…)'
                : largeOutput
                  ? `Result (${size(output)}; the box shows the beginning)`
                  : 'Result'
            }
            value={beginning(output)}
            rows={lines(input)}
            wrap={false}
            actions={
              <>
                <CopyButton text={output} label={largeOutput ? 'Copy all' : 'Copy'} />
                <Button onClick={() => download(output, to === 'yaml' ? 'result.yaml' : 'result.json')} disabled={output === ''}>
                  Download
                </Button>
              </>
            }
          />
          <div role="status" className="mt-2 text-sm text-notice">
            {shown?.ok && shown.notes.map((note) => <p key={note} className="m-0 mt-1">{note}</p>)}
          </div>
        </div>
      </div>

      <div className="mt-8 flex max-w-2xl flex-col gap-3 text-sm text-text-muted">
        <p className="m-0">
          JSON is checked strictly, as a program would read it: no comments, no trailing commas, double quotes only. When
          it is formatted or minified, only the white space changes. Every number, string and key is copied as it was
          written, so a large number such as <code>12345678901234567890</code> or a price such as <code>1.10</code> is
          not rounded.
        </p>
        <p className="m-0">
          YAML is read as YAML 1.2. Formatting it keeps comments, anchors and several documents in one text. Converting
          it to JSON cannot keep those: comments are left out, aliases are written out in full, and what JSON cannot
          hold is refused with the reason. From JSON to YAML, text that an older YAML reader would take for something
          else, such as <code>no</code> or <code>on</code>, is put in quotes.
        </p>
        <p className="m-0">
          With “Detect”, text that opens with <code>{'{'}</code> or <code>[</code> is read as JSON; choose YAML by hand
          for YAML written with brackets. A text of several megabytes is best opened as a file: the boxes then show
          only its beginning, which keeps the page quick, and the whole result can be copied or downloaded. Everything is computed on this page and nothing is sent or stored anywhere.
        </p>
      </div>
    </>
  )
}
