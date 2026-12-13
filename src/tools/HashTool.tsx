import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import { Button } from '../components/Button'
import { Choice } from '../components/Choice'
import { CopyButton } from '../components/CopyButton'
import { Explanation } from '../components/Explanation'
import { fieldClass } from '../components/styles'
import { TextBox } from '../components/TextBox'
import { utf8Encode } from '../lib/encoding'
import {
  algorithmLabel,
  algorithmOf,
  ALGORITHMS,
  compareExpected,
  formatBytes,
  hashAll,
  type Algorithm,
  type Comparison,
} from '../lib/hash'
import type { HashReply, HashRequest } from '../lib/hash.worker'

type Mode = 'text' | 'file'

/** One file being hashed, or done. */
type Run =
  | { state: 'running'; file: File; algorithm: Algorithm; done: number }
  | { state: 'done'; file: File; algorithm: Algorithm; hex: string }
  | { state: 'stopped'; file: File; algorithm: Algorithm; message: string }

export function HashTool() {
  const [mode, setMode] = useState<Mode>('text')
  const [text, setText] = useState('')
  const [expected, setExpected] = useState('')
  const [algorithm, setAlgorithm] = useState<Algorithm>('sha256')
  const [run, setRun] = useState<Run | null>(null)
  const [dragging, setDragging] = useState(false)
  const worker = useRef<Worker | null>(null)

  const textHashes = useMemo(() => hashAll(utf8Encode(text)), [text])

  function stopWorker() {
    worker.current?.terminate()
    worker.current = null
  }
  // Leaving the page ends a hash that is still running.
  useEffect(() => stopWorker, [])

  function hashFile(file: File, withAlgorithm: Algorithm) {
    stopWorker()
    setRun({ state: 'running', file, algorithm: withAlgorithm, done: 0 })
    // Built by Vite as a file of this site; the policy allows no other source.
    const next = new Worker(new URL('../lib/hash.worker.ts', import.meta.url), { type: 'module' })
    worker.current = next
    next.onmessage = (event: MessageEvent<HashReply>) => {
      const reply = event.data
      if (reply.type === 'progress') {
        setRun({ state: 'running', file, algorithm: withAlgorithm, done: reply.done })
      } else {
        setRun(
          reply.type === 'done'
            ? { state: 'done', file, algorithm: withAlgorithm, hex: reply.hex }
            : { state: 'stopped', file, algorithm: withAlgorithm, message: reply.message },
        )
        stopWorker()
      }
    }
    next.onerror = () => {
      setRun({ state: 'stopped', file, algorithm: withAlgorithm, message: 'Hashing failed in this browser.' })
      stopWorker()
    }
    next.postMessage({ file, algorithm: withAlgorithm } satisfies HashRequest)
  }

  function chooseFile(file: File | undefined) {
    if (file) hashFile(file, algorithm)
  }

  function chooseAlgorithm(next: Algorithm) {
    setAlgorithm(next)
    if (run && run.algorithm !== next) hashFile(run.file, next)
  }

  function changeExpected(value: string) {
    setExpected(value)
    // A pasted checksum says which algorithm it is; for a file, use that one.
    const wanted = algorithmOf(value)
    if (mode === 'file' && wanted && wanted !== algorithm) chooseAlgorithm(wanted)
  }

  function cancel() {
    stopWorker()
    if (run) setRun({ state: 'stopped', file: run.file, algorithm: run.algorithm, message: 'Cancelled.' })
  }

  function drop(event: DragEvent) {
    event.preventDefault()
    setDragging(false)
    chooseFile(event.dataTransfer.files[0])
  }

  // No text is no input: its hashes are not shown, and nothing can match
  // them. An empty file is input, and has a hash.
  const hasText = text !== ''
  const fileHashes = run?.state === 'done' ? { [run.algorithm]: run.hex } : {}
  const comparison = compareExpected(expected, mode === 'text' ? (hasText ? textHashes : {}) : fileHashes)
  const matched = comparison.state === 'match' ? comparison.algorithm : null

  return (
    <>
      <Choice
        legend="Hash"
        name="mode"
        options={[
          { value: 'text', label: 'Text' },
          { value: 'file', label: 'A file' },
        ]}
        value={mode}
        onChange={setMode}
      />

      <div className="mt-5">
        {mode === 'text' ? (
          <TextBox
            label="Text to hash"
            value={text}
            onChange={setText}
            rows={5}
            placeholder="Type or paste text"
            note={hasText ? undefined : 'The hashes appear here.'}
          />
        ) : (
          <>
            <Choice
              legend="Algorithm"
              name="algorithm"
              options={ALGORITHMS.map((a) => ({ value: a.id, label: a.label }))}
              value={algorithm}
              onChange={chooseAlgorithm}
            />
            <p className="mt-2 mb-4 text-sm text-text-muted">{ALGORITHMS.find((a) => a.id === algorithm)?.note}</p>
            <label
              onDragOver={(e) => {
                e.preventDefault()
                setDragging(true)
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={drop}
              className={`block cursor-pointer rounded-lg border-2 border-dashed p-6 text-center has-focus-visible:outline-2 has-focus-visible:outline-accent ${
                dragging ? 'border-accent bg-surface-2' : 'border-border bg-surface hover:border-accent'
              }`}
            >
              <input
                type="file"
                className="sr-only"
                onChange={(e) => {
                  chooseFile(e.target.files?.[0])
                  // So that choosing the same file again starts a new hash.
                  e.target.value = ''
                }}
              />
              <span className="font-semibold">Choose a file</span>
              <span className="text-text-muted"> or drop one here</span>
              <span className="mt-1 block text-sm text-text-muted">
                The file is read on your device. It is not uploaded.
              </span>
            </label>
            <div className="mt-4 min-h-24" aria-live="polite">
              {run ? (
                <FileResult run={run} matched={matched === run.algorithm} onCancel={cancel} />
              ) : (
                <p className="m-0 text-sm text-text-muted">The file’s hash appears here.</p>
              )}
            </div>
          </>
        )}
      </div>

      <label className="mt-2 block">
        <span className="mb-1.5 block text-sm text-text-muted">Expected value (optional)</span>
        <input
          type="text"
          value={expected}
          onChange={(e) => changeExpected(e.target.value)}
          placeholder="Paste the checksum the download page gives"
          spellCheck={false}
          autoCorrect="off"
          autoCapitalize="off"
          autoComplete="off"
          className={`block w-full ${fieldClass({ mono: true })}`}
        />
      </label>
      <p role="status" className="mt-2 mb-0 min-h-6 text-sm">
        <Verdict comparison={comparison} hasInput={mode === 'text' ? hasText : run !== null} mode={mode} />
      </p>

      {mode === 'text' && hasText && (
        <dl className="mt-4 mb-0 grid gap-3">
          {ALGORITHMS.map((a) => (
            <HashRow key={a.id} label={a.label} hex={textHashes[a.id]} matched={matched === a.id} />
          ))}
        </dl>
      )}

      <Explanation
        lead={
          <>
            Text is hashed as UTF-8, exactly as typed: a line break at the end changes the result (<code>echo</code>{' '}
            adds one, <code>printf</code> does not).
          </>
        }
      >
        <p>
          The results are the same as from <code>sha256sum</code>, <code>sha512sum</code> and <code>sha1sum</code>.
        </p>
      </Explanation>
    </>
  )
}

function HashRow({ label, hex, matched }: { label: string; hex: string; matched: boolean }) {
  return (
    <div className={`rounded-lg border bg-surface p-3 ${matched ? 'border-ok' : 'border-border'}`}>
      <dt className="flex flex-wrap items-center justify-between gap-2 text-sm text-text-muted">
        <span>
          {label}
          {matched && <span className="ml-2 font-semibold text-ok">Matches</span>}
        </span>
        <CopyButton text={hex} />
      </dt>
      <dd className="m-0 mt-2 font-mono text-[13px] break-all sm:text-sm">{hex}</dd>
    </div>
  )
}

function FileResult({ run, matched, onCancel }: { run: Run; matched: boolean; onCancel: () => void }) {
  const size = run.file.size
  const name = (
    <p className="m-0 text-sm break-all">
      <span className="font-semibold">{run.file.name}</span>
      <span className="text-text-muted"> · {formatBytes(size)}</span>
    </p>
  )
  if (run.state === 'running') {
    const percent = size === 0 ? 100 : Math.floor((run.done / size) * 100)
    return (
      <div className="rounded-lg border border-border bg-surface p-3">
        {name}
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <progress className="h-2 min-w-40 flex-1 accent-accent" value={run.done} max={Math.max(1, size)} />
          <span className="w-12 text-right text-sm text-text-muted">{percent}%</span>
          <Button onClick={onCancel}>Cancel</Button>
        </div>
        <p className="mt-2 mb-0 text-sm text-text-muted">Computing {algorithmLabel(run.algorithm)}…</p>
      </div>
    )
  }
  if (run.state === 'stopped') {
    return (
      <div className="rounded-lg border border-border bg-surface p-3">
        {name}
        <p className="mt-2 mb-0 text-sm text-danger">{run.message}</p>
      </div>
    )
  }
  return (
    <div className="grid gap-2">
      {name}
      <dl className="m-0">
        <HashRow label={algorithmLabel(run.algorithm)} hex={run.hex} matched={matched} />
      </dl>
    </div>
  )
}

function Verdict({ comparison, hasInput, mode }: { comparison: Comparison; hasInput: boolean; mode: Mode }) {
  switch (comparison.state) {
    case 'empty':
      return null
    case 'notAHash':
      return <span className="text-danger">{comparison.reason}</span>
    case 'waiting':
      return (
        <span className="text-text-muted">
          {hasInput
            ? `This looks like ${algorithmLabel(comparison.algorithm)}; waiting for the result.`
            : `This looks like ${algorithmLabel(comparison.algorithm)}. ${mode === 'text' ? 'Type a text' : 'Choose a file'} to compare it with.`}
        </span>
      )
    case 'match':
      return <span className="font-semibold text-ok">✓ Matches the {algorithmLabel(comparison.algorithm)} hash.</span>
    case 'different':
      return (
        <span className="font-semibold text-danger">
          ✗ Does not match the {algorithmLabel(comparison.algorithm)} hash: the values differ from character{' '}
          {comparison.position} on.
        </span>
      )
  }
}
