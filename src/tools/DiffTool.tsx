import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Actions } from '../components/Actions'
import { Button } from '../components/Button'
import { Checkbox } from '../components/Checkbox'
import { Choice } from '../components/Choice'
import { CopyButton } from '../components/CopyButton'
import { Explanation } from '../components/Explanation'
import { TextBox } from '../components/TextBox'
import { beginning, LARGE, size } from '../lib/bigtext'
import { saveText } from '../lib/download'
import { remarks, splitLines, summary, unified, type Block, type Compared, type Lines, type Part } from '../lib/diff'
import type { DiffReply, DiffRequest } from '../lib/diff.worker'
import { formatJson } from '../lib/json'
import { grouped } from '../lib/notation'

const EXAMPLE = {
  left: `server {
    listen 80;
    server_name example.org;
    root /var/www/html;
    index index.html;

    location / {
        try_files $uri $uri/ =404;
    }

    location /status {
        allow 192.168.1.0/24;
        deny all;
    }

    access_log /var/log/nginx/access.log;
    error_log /var/log/nginx/error.log warn;
}
`,
  right: `server {
    listen 443 ssl;
    server_name example.org www.example.org;
    root /var/www/html;
    index index.html;

    ssl_certificate /etc/ssl/example.org.pem;
    ssl_certificate_key /etc/ssl/example.org.key;

    location / {
        try_files $uri $uri/ =404;
    }

    location /status {
        allow 192.168.1.0/24;
        allow 10.20.0.0/16;
        deny all;
    }

    error_log /var/log/nginx/error.log warn;
}
`,
}

type View = 'side' | 'inline'
const VIEWS: { value: View; label: string }[] = [
  { value: 'side', label: 'Side by side' },
  { value: 'inline', label: 'One column' },
]

/** How long typing must pause before the texts are compared. */
const PAUSE_MS = 150
/** Unchanged lines shown around a change; longer stretches are folded. */
const AROUND = 3
/** A fold hides at least this many lines; fewer are simply shown. */
const FOLD_FROM = 4
/** The page shows this many rows of the comparison; the copy has all. */
const ROWS = 3000

type Side = 'left' | 'right'
interface Result {
  compared: Compared
  a: Lines
  b: Lines
}

/** What the page shows of the comparison: stretches of lines, and folds
 * that stand for unchanged lines left out. */
type Piece = { block: Block; index: number } | { fold: number; index: number }

/** The comparison cut down for the page: long unchanged stretches folded
 * unless opened, and no more than `most` rows in all. */
function layout(blocks: Block[], opened: Set<number>, view: View, most: number): { pieces: Piece[]; cut: boolean } {
  const pieces: Piece[] = []
  let room = most
  const same = (index: number, left: number, right: number, count: number) => {
    const shown = Math.min(count, room)
    if (shown > 0) pieces.push({ block: { kind: 'same', left, right, count: shown }, index })
    room -= shown
  }
  for (let index = 0; index < blocks.length && room > 0; index++) {
    const block = blocks[index]
    if (block.kind === 'change') {
      // In one column the removed lines come first, then the added ones.
      const removed = Math.min(block.removed, room)
      const added = Math.min(block.added, view === 'side' ? room : room - removed)
      pieces.push({ block: { ...block, removed, added }, index })
      room -= view === 'side' ? Math.max(removed, added) : removed + added
      if (removed < block.removed || added < block.added) room = 0
      continue
    }
    const head = index === 0 ? 0 : AROUND
    const tail = index === blocks.length - 1 ? 0 : AROUND
    const hidden = block.count - head - tail
    if (opened.has(index) || hidden < FOLD_FROM) {
      same(index, block.left, block.right, block.count)
      continue
    }
    same(index, block.left, block.right, head)
    if (room > 0) pieces.push({ fold: hidden, index })
    if (room > 0) same(index, block.left + block.count - tail, block.right + block.count - tail, tail)
  }
  const last = blocks[blocks.length - 1]
  const reached = pieces[pieces.length - 1]
  const cut =
    room <= 0 &&
    !!last &&
    !!reached &&
    !(
      reached.index === blocks.length - 1 &&
      ('fold' in reached ||
        (reached.block.kind === 'same' && last.kind === 'same' && reached.block.left + reached.block.count === last.left + last.count) ||
        (reached.block.kind === 'change' && last.kind === 'change' && reached.block.removed === last.removed && reached.block.added === last.added))
    )
  return { pieces, cut }
}

const NUMBER = 'w-px px-2 py-0.5 text-right align-top text-xs leading-5 whitespace-nowrap text-text-muted select-none'
// A wrapped line continues under its text, not under its sign.
const TEXT = 'py-0.5 pr-2 pl-4 -indent-4 align-top whitespace-pre-wrap break-all'
// Side by side a line is not broken: a config line cut mid-word is hard to
// read. The comparison scrolls sideways inside its own box instead.
const TEXT_SIDE = 'w-1/2 py-0.5 pr-4 align-top whitespace-pre'
const LOOK = { same: '', removed: 'bg-danger/15', added: 'bg-ok/15' }
const MARK = { removed: 'bg-danger/40', added: 'bg-ok/40' }

/** The sign in front of a line, with its meaning for a screen reader:
 * colour is not the only thing that tells the lines apart. */
function Sign({ kind }: { kind: 'same' | 'removed' | 'added' }) {
  if (kind === 'same') return <span className="inline-block w-4 indent-0 select-none" />
  return (
    <span className="inline-block w-4 indent-0 text-text-muted select-none">
      <span aria-hidden="true">{kind === 'removed' ? '−' : '+'}</span>
      <span className="sr-only">{kind === 'removed' ? 'Removed: ' : 'Added: '}</span>
    </span>
  )
}

function LineText({ text, parts, kind }: { text: string; parts?: Part[] | null; kind: 'same' | 'removed' | 'added' }) {
  if (!parts || kind === 'same') return <>{text}</>
  return (
    <>
      {parts.map((part, i) =>
        part.changed ? (
          <mark key={i} className={`rounded-sm text-text ${MARK[kind]}`}>
            {part.text}
          </mark>
        ) : (
          part.text
        ),
      )}
    </>
  )
}

function Fold({ count, onOpen }: { count: number; onOpen: () => void }) {
  return (
    <tr>
      <td colSpan={4} className="bg-surface-2 px-2 py-1 text-center font-display text-sm text-text-muted">
        <button type="button" onClick={onOpen} className="cursor-pointer border-0 bg-transparent p-0 text-sm text-accent hover:underline">
          Show {grouped(count)} unchanged lines
        </button>
      </td>
    </tr>
  )
}

/** Old and new line in one column, as `diff -u` prints them. */
function InlineRows({ block, a, b }: { block: Block; a: Lines; b: Lines }) {
  const rows: ReactNode[] = []
  const row = (kind: 'same' | 'removed' | 'added', left: number | null, right: number | null, text: string, parts?: Part[] | null) =>
    rows.push(
      <tr key={`${kind}${left ?? right}`} className={LOOK[kind]}>
        <td className={NUMBER}>{left === null ? '' : left + 1}</td>
        <td className={NUMBER}>{right === null ? '' : right + 1}</td>
        <td className={TEXT}>
          <Sign kind={kind} />
          <LineText text={text} parts={parts} kind={kind} />
        </td>
      </tr>,
    )
  if (block.kind === 'same') {
    for (let o = 0; o < block.count; o++) row('same', block.left + o, block.right + o, b.lines[block.right + o])
  } else {
    for (let o = 0; o < block.removed; o++) row('removed', block.left + o, null, a.lines[block.left + o], block.parts[o]?.[0])
    for (let o = 0; o < block.added; o++) row('added', null, block.right + o, b.lines[block.right + o], block.parts[o]?.[1])
  }
  return <>{rows}</>
}

/** Old line on the left, new line on the right. */
function SideRows({ block, a, b }: { block: Block; a: Lines; b: Lines }) {
  const rows: ReactNode[] = []
  const half = (kind: 'same' | 'removed' | 'added', index: number | null, text: string, parts?: Part[] | null) =>
    index === null ? (
      <>
        <td className="bg-surface-2/60" />
        <td className="bg-surface-2/60" />
      </>
    ) : (
      <>
        <td className={`${NUMBER} ${LOOK[kind]}`}>{index + 1}</td>
        <td className={`${TEXT_SIDE} ${LOOK[kind]}`}>
          <Sign kind={kind} />
          <LineText text={text} parts={parts} kind={kind} />
        </td>
      </>
    )
  if (block.kind === 'same') {
    for (let o = 0; o < block.count; o++) {
      rows.push(
        <tr key={block.left + o}>
          {half('same', block.left + o, a.lines[block.left + o])}
          {half('same', block.right + o, b.lines[block.right + o])}
        </tr>,
      )
    }
  } else {
    for (let o = 0; o < Math.max(block.removed, block.added); o++) {
      rows.push(
        <tr key={`c${block.left + o}-${block.right + o}`}>
          {half('removed', o < block.removed ? block.left + o : null, a.lines[block.left + o], block.parts[o]?.[0])}
          {half('added', o < block.added ? block.right + o : null, b.lines[block.right + o], block.parts[o]?.[1])}
        </tr>,
      )
    }
  }
  return <>{rows}</>
}

export function DiffTool() {
  const [texts, setTexts] = useState({ left: '', right: '' })
  const [view, setView] = useState<View>(() => (window.matchMedia('(min-width: 768px)').matches ? 'side' : 'inline'))
  const [ignoreCase, setIgnoreCase] = useState(false)
  const [ignoreSpace, setIgnoreSpace] = useState(false)
  /** Compare the texts as indented JSON; the boxes keep what was pasted. */
  const [asJson, setAsJson] = useState(false)
  /** Why a side could not be formatted in the last run. */
  const [notJson, setNotJson] = useState<Partial<Record<Side, string>>>({})
  const [result, setResult] = useState<Result | null>(null)
  const [working, setWorking] = useState(false)
  const [failed, setFailed] = useState(false)
  /** A message under a box: a file that could not be read. */
  const [errors, setErrors] = useState<Partial<Record<Side, string>>>({})
  /** The folds the visitor opened, for the result they were opened in. */
  const [opened, setOpened] = useState<{ of: Result | null; blocks: Set<number> }>({ of: null, blocks: new Set() })

  const pickers = { left: useRef<HTMLInputElement>(null), right: useRef<HTMLInputElement>(null) }
  const worker = useRef<Worker | null>(null)
  const busy = useRef(false)
  const lastId = useRef(0)
  /** The texts of the run that is going or was last finished: as typed, or
   * as formatted JSON. */
  const sent = useRef({ left: '', right: '' })

  function stopWorker() {
    worker.current?.terminate()
    worker.current = null
    busy.current = false
  }
  // Leaving the page ends a run that is still going.
  useEffect(() => stopWorker, [])

  const { left, right } = texts
  const both = left !== '' && right !== ''

  useEffect(() => {
    const id = ++lastId.current
    if (!both) {
      stopWorker()
      return
    }
    const timer = setTimeout(() => {
      // A run for texts that have changed since is of no use: end it.
      if (busy.current) stopWorker()
      if (!worker.current) {
        // Built by Vite as a file of this site; the policy allows no other source.
        const next = new Worker(new URL('../lib/diff.worker.ts', import.meta.url), { type: 'module' })
        next.onmessage = (event: MessageEvent<DiffReply>) => {
          busy.current = false
          if (event.data.id !== lastId.current) return
          const { compared } = event.data
          setResult(compared && { compared, a: splitLines(sent.current.left), b: splitLines(sent.current.right) })
          setFailed(compared === null)
          setWorking(false)
        }
        next.onerror = () => {
          stopWorker()
          setResult(null)
          setFailed(true)
          setWorking(false)
        }
        worker.current = next
      }
      // With the JSON option both texts are written with one value per
      // line first, so that documents on a single line can be compared. It
      // changes nothing unless both are JSON.
      const texts = { left, right }
      const problems: Partial<Record<Side, string>> = {}
      if (asJson) {
        const formatted = { left: formatJson(left, '  '), right: formatJson(right, '  ') }
        for (const side of ['left', 'right'] as const) {
          const one = formatted[side]
          if (!one.ok) problems[side] = `Not JSON (line ${one.line}, column ${one.column}), so the texts are compared as written.`
        }
        if (formatted.left.ok && formatted.right.ok) {
          texts.left = `${formatted.left.output}\n`
          texts.right = `${formatted.right.output}\n`
        }
      }
      setNotJson(problems)
      busy.current = true
      setWorking(true)
      sent.current = texts
      worker.current.postMessage({ id, ...texts, options: { ignoreCase, ignoreSpace } } satisfies DiffRequest)
    }, PAUSE_MS)
    return () => clearTimeout(timer)
  }, [left, right, both, ignoreCase, ignoreSpace, asJson])

  function change(side: Side, text: string) {
    setTexts((now) => ({ ...now, [side]: text }))
    setErrors((now) => ({ ...now, [side]: undefined }))
  }

  async function openFile(side: Side, file: File | undefined) {
    if (!file) return
    try {
      change(side, await file.text())
    } catch {
      setErrors((now) => ({ ...now, [side]: 'The file could not be read. It may have been moved or changed; choose it again.' }))
    }
  }

  const shown = both ? result : null
  const openedNow = opened.of === shown ? opened.blocks : null
  const { pieces, cut } = useMemo(
    () => (shown ? layout(shown.compared.blocks, openedNow ?? new Set(), view, ROWS) : { pieces: [], cut: false }),
    [shown, openedNow, view],
  )
  const patch = useMemo(() => (shown ? unified(shown.a, shown.b, shown.compared.blocks) : ''), [shown])
  const differs = shown ? shown.compared.changed + shown.compared.added + shown.compared.removed > 0 : false
  const open = (index: number) => setOpened({ of: shown, blocks: new Set([...(openedNow ?? []), index]) })

  const status = !both
    ? left === '' && right === ''
      ? ''
      : 'Enter the other text to compare the two.'
    : working
      ? 'Working…'
      : failed
        ? 'The texts could not be compared: the page could not run its background code.'
        : shown
          ? summary(shown.compared)
          : ''

  const box = (side: Side, label: string, placeholder: string) => {
    const text = texts[side]
    const large = text.length > LARGE
    return (
      <TextBox
        label={`${label}${large ? ` (${size(text)}; the box shows the beginning and cannot be edited)` : ''}`}
        value={beginning(text)}
        onChange={large ? undefined : (value) => change(side, value)}
        error={errors[side] ?? (asJson && both ? notJson[side] : undefined)}
        rows={10}
        wrap={false}
        placeholder={placeholder}
        actions={
          <>
            <Button onClick={() => pickers[side].current?.click()}>Open a file</Button>
            <input
              ref={pickers[side]}
              type="file"
              hidden
              onChange={(event) => {
                void openFile(side, event.target.files?.[0])
                // So that the same file can be chosen again.
                event.target.value = ''
              }}
            />
          </>
        }
      />
    )
  }

  return (
    <>
      <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
        <Choice legend="Show the lines" name="view" options={VIEWS} value={view} onChange={setView} />
        <div className="flex flex-wrap gap-x-6 gap-y-2.5 pb-2 max-sm:pb-0">
          <Checkbox label="Ignore upper and lower case" checked={ignoreCase} onChange={setIgnoreCase} />
          <Checkbox label="Ignore changes in white space" checked={ignoreSpace} onChange={setIgnoreSpace} />
          <Checkbox label="Format both as JSON first" checked={asJson} onChange={setAsJson} />
        </div>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        {box('left', 'Original', 'Paste the first text')}
        {box('right', 'Changed', 'Paste the second text')}
      </div>

      <Actions className="mt-3">
        <Button
          onClick={() => {
            setTexts(EXAMPLE)
            setErrors({})
          }}
        >
          Show an example
        </Button>
        <Button
          onClick={() => {
            setTexts({ left: right, right: left })
            setErrors({ left: errors.right, right: errors.left })
          }}
          disabled={left === '' && right === ''}
        >
          Swap
        </Button>
        <Button
          onClick={() => {
            setTexts({ left: '', right: '' })
            setErrors({})
          }}
          disabled={left === '' && right === ''}
        >
          Clear
        </Button>
      </Actions>

      <p role="status" className="mt-5 mb-0 min-h-6">
        {status || <span className="text-sm text-text-muted">The differences appear here.</span>}
      </p>
      {shown && !working && (
        <div className="text-sm text-notice">
          {remarks(shown.a, shown.b, shown.compared).map((remark) => (
            <p key={remark} className="m-0 mt-1">
              {remark}
            </p>
          ))}
        </div>
      )}

      {shown && differs && (
        <>
          {/* Side by side the box scrolls sideways, and can be reached and
              scrolled with the keyboard; the page itself never does. The
              box is "relative" so that the words for screen readers, which
              are placed absolutely, scroll with it and do not widen the page. */}
          <div
            {...(view === 'side' ? { tabIndex: 0, role: 'region', 'aria-label': 'The comparison, side by side' } : {})}
            className={`relative mt-3 rounded-lg border border-border bg-surface ${view === 'side' ? 'overflow-x-auto' : 'overflow-hidden'}`}
          >
            <table className={`border-collapse font-mono text-[13px] sm:text-sm ${view === 'side' ? 'w-max min-w-full' : 'w-full'}`}>
              <caption className="sr-only">
                {view === 'side'
                  ? 'The two texts line by line: line number and line of the original, then of the changed text.'
                  : 'The two texts line by line: line number in the original, line number in the changed text, and the line.'}
              </caption>
              <tbody>
                {pieces.map((piece, i) =>
                  'fold' in piece ? (
                    <Fold key={`f${i}`} count={piece.fold} onOpen={() => open(piece.index)} />
                  ) : view === 'side' ? (
                    <SideRows key={i} block={piece.block} a={shown.a} b={shown.b} />
                  ) : (
                    <InlineRows key={i} block={piece.block} a={shown.a} b={shown.b} />
                  ),
                )}
              </tbody>
            </table>
          </div>
          {cut && (
            <p className="mt-2 mb-0 text-sm text-text-muted">
              The comparison is long: its first {grouped(ROWS)} lines are shown. The copy and the download
              have all of it.
            </p>
          )}
          <Actions className="mt-3">
            <CopyButton text={patch} label="Copy as unified diff" />
            <Button onClick={() => saveText(patch, 'changes.diff')} disabled={patch === ''}>
              Download
            </Button>
          </Actions>
        </>
      )}

      <Explanation
        lead={
          <>
            The texts are compared line by line, the way <code>diff</code> and <code>git</code> do.
          </>
        }
      >
        <p className="m-0">
          The result is the fewest removed and added lines that turn the original into the changed text. A removed line marked with − and
          an added one marked with + that stand against each other count as one changed line, and the words that differ
          in them are marked. A block that was moved shows as removed in one place and added in the other.
        </p>
        <p className="m-0">
          Windows and Unix line endings count as the same, and so does a missing line break at the very end; the page
          says when the texts differ in these. “Format both as JSON first” compares two JSON documents with one value
          per line, so that documents written on a single line can be compared; only white space differs from what you
          pasted, and the boxes keep it. The unified diff is the format of <code>diff -u</code> and can be applied with{' '}
          <code>patch</code>, unless one of the three options is on.
        </p>
      </Explanation>
    </>
  )
}
