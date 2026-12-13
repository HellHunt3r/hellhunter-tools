import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Button } from '../components/Button'
import { Checkbox } from '../components/Checkbox'
import { CopyButton } from '../components/CopyButton'
import { Explanation } from '../components/Explanation'
import { TextBox } from '../components/TextBox'
import { clean, codePoint, describe, inspect, KINDS, MOST, summarize, utf8Hex, type Char, type Flag, type Kind } from '../lib/unicode'

const cp = String.fromCodePoint
/** Written as numbers, so that this file holds no hidden character itself:
 * a Cyrillic а in a domain, a zero-width space in a name, the Trojan Source
 * trick in a line of code, and a no-break space. */
const EXAMPLE = [
  `Please sign in at p${cp(0x430)}ypal.com to confirm your account.`,
  `user${cp(0x200b)}name = "admin"`,
  `access_level = "user${cp(0x202e)} ${cp(0x2066)}// check if admin${cp(0x2069)} ${cp(0x2066)}"`,
  `Total: 1${cp(0xa0)}000 EUR`,
].join('\n')

/** How long typing must pause before the text is looked at. */
const PAUSE_MS = 150
/** The marked text and the table show only so much; the counts are of all. */
const SHOWN_CHARS = 20_000
const SHOWN_ROWS = 1000
const LISTED = 50

const CHIP: Record<Kind, string> = {
  bidi: 'border-danger bg-danger/25',
  invisible: 'border-danger bg-danger/25',
  control: 'border-danger bg-danger/25',
  broken: 'border-danger bg-danger/25',
  space: 'border-notice bg-notice/20',
  private: 'border-notice bg-notice/20',
  unassigned: 'border-notice bg-notice/20',
}

/** A flagged character made visible: its short name in a box. */
function Chip({ flag }: { flag: Flag }) {
  return (
    <mark title={flag.name} className={`mx-px rounded-sm border px-1 font-display text-[11px] font-semibold text-text ${CHIP[flag.kind]}`}>
      {flag.short}
    </mark>
  )
}

/** How a character is shown in the table: itself, or what it is when it
 * has no shape of its own. */
function Shape({ char }: { char: Char }) {
  if (char.flag) return <Chip flag={char.flag} />
  const name = char.code === 0x20 ? 'space' : char.code === 0x0a ? 'line feed' : char.code === 0x0d ? 'carriage return' : char.code === 0x09 ? 'tab' : null
  if (name) return <span className="font-display text-xs text-text-muted">{name}</span>
  // A combining mark needs something to sit on.
  return <>{describe(char.code).category.startsWith('Mark') ? `${cp(0x25cc)}${char.text}` : char.text}</>
}

/** The text with every flagged character shown as a box and every word
 * that mixes alphabets underlined. */
function Marked({ chars, mixedAt }: { chars: Char[]; mixedAt: Set<number> }) {
  const out: ReactNode[] = []
  let plain = ''
  let wavy = false
  const flush = (key: number) => {
    if (plain === '') return
    out.push(
      wavy ? (
        <span key={key} className="underline decoration-notice decoration-wavy decoration-2 underline-offset-4">
          {plain}
        </span>
      ) : (
        plain
      ),
    )
    plain = ''
  }
  for (const char of chars) {
    const inMixed = mixedAt.has(char.index)
    if (char.flag) {
      flush(char.index)
      out.push(<Chip key={`f${char.index}`} flag={char.flag} />)
      // A line or paragraph separator still breaks the line here.
      if (char.code === 0x2028 || char.code === 0x2029) out.push('\n')
      continue
    }
    if (inMixed !== wavy) {
      flush(char.index)
      wavy = inMixed
    }
    plain += char.text
  }
  flush(chars.length)
  return <>{out}</>
}

export function UnicodeTool() {
  const [text, setText] = useState('')
  /** The text that is looked at: `text`, once typing has paused. */
  const [settled, setSettled] = useState('')
  /** "Only the flagged ones" as the visitor set it, or null while they have
   * not: then it is on whenever something is flagged, so that the table
   * is not as long as the text. Clear makes it null again. */
  const [flaggedChoice, setFlaggedChoice] = useState<boolean | null>(null)
  const [spaces, setSpaces] = useState(true)

  useEffect(() => {
    const timer = setTimeout(() => setSettled(text), PAUSE_MS)
    return () => clearTimeout(timer)
  }, [text])

  const found = useMemo(() => (settled === '' ? null : inspect(settled)), [settled])
  const cleaned = useMemo(() => clean(settled, { spaces }), [settled, spaces])
  const mixedAt = useMemo(() => {
    const at = new Set<number>()
    for (const word of found?.mixed ?? []) for (let i = word.from; i <= word.to; i++) at.add(i)
    return at
  }, [found])

  /** Every flagged character once, with how often and where first. */
  const findings = useMemo(() => {
    const byCode = new Map<number, { char: Char; flag: Flag; count: number }>()
    for (const char of found?.chars ?? []) {
      if (!char.flag) continue
      const seen = byCode.get(char.code)
      if (seen) seen.count++
      else byCode.set(char.code, { char, flag: char.flag, count: 1 })
    }
    const order = KINDS.map((k) => k.kind)
    return [...byCode.values()].sort((a, b) => order.indexOf(a.flag.kind) - order.indexOf(b.flag.kind) || a.char.index - b.char.index)
  }, [found])

  const anyFlagged = found !== null && (found.flagged > 0 || found.mixed.length > 0)
  const onlyFlagged = flaggedChoice ?? anyFlagged

  function change(next: string) {
    setText(next)
    if (next === '') setFlaggedChoice(null)
  }

  const rows = useMemo(() => {
    const all = found?.chars ?? []
    return onlyFlagged ? all.filter((char) => char.flag || mixedAt.has(char.index)) : all
  }, [found, onlyFlagged, mixedAt])

  const changes = cleaned.removed + cleaned.replaced
  const willDo = [
    cleaned.removed > 0 ? `takes out ${cleaned.removed.toLocaleString('en-US')} hidden character${cleaned.removed === 1 ? '' : 's'}` : '',
    cleaned.replaced > 0 ? `turns ${cleaned.replaced.toLocaleString('en-US')} unusual space${cleaned.replaced === 1 ? ' into a normal one' : 's into normal ones'}` : '',
  ].filter(Boolean)

  return (
    <>
      <TextBox
        label="Text to look at"
        value={text}
        onChange={change}
        rows={6}
        placeholder="Paste a text, a link or a piece of code"
        actions={
          <>
            <Button onClick={() => setText(EXAMPLE)}>Show an example</Button>
            <Button onClick={() => change('')} disabled={text === ''}>
              Clear
            </Button>
          </>
        }
      />

      <p role="status" className={`mt-5 mb-0 min-h-6 ${anyFlagged ? 'font-semibold text-notice' : ''}`}>
        {found ? summarize(found) : <span className="text-sm text-text-muted">What the text contains appears here.</span>}
      </p>
      {found?.cut && (
        <p className="mt-1 mb-0 text-sm text-text-muted">
          The text is long: its first {MOST.toLocaleString('en-US')} characters were looked at. The cleaned copy covers all of it.
        </p>
      )}

      {found && anyFlagged && (
        <>
          <h2 className="mt-5 mb-1.5 text-sm font-normal text-text-muted">
            The text with its hidden characters shown
            {found.chars.length > SHOWN_CHARS && ' (the beginning)'}
          </h2>
          <pre className="m-0 max-h-96 overflow-auto rounded-lg border border-border bg-surface p-3 font-mono text-[13px] leading-6 whitespace-pre-wrap break-all text-text sm:text-sm sm:leading-6">
            <Marked chars={found.chars.slice(0, SHOWN_CHARS)} mixedAt={mixedAt} />
          </pre>

          <h2 className="mt-6 mb-1.5 text-sm font-normal text-text-muted">
            What was found
            {findings.length + found.mixed.length > LISTED && ` (the first ${LISTED})`}
          </h2>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {findings.slice(0, LISTED).map(({ char, flag, count }) => (
              <li key={char.code} className="rounded-lg border border-border bg-surface p-3 text-sm">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <Chip flag={flag} />
                  <span className="font-mono">{codePoint(char.code)}</span>
                  <span>{flag.name}</span>
                  <span className="text-text-muted">
                    {count === 1 ? 'once' : `${count.toLocaleString('en-US')} times`}, {count === 1 ? '' : 'first '}in line {char.line} at character{' '}
                    {(char.index + 1).toLocaleString('en-US')}
                  </span>
                </div>
                <p className="mt-1.5 mb-0 text-text-muted">{flag.reason}</p>
              </li>
            ))}
            {found.mixed.slice(0, Math.max(0, LISTED - findings.length)).map((word) => (
              <li key={`w${word.from}`} className="rounded-lg border border-border bg-surface p-3 text-sm">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="font-mono break-all underline decoration-notice decoration-wavy decoration-2 underline-offset-4">{word.text}</span>
                  <span>mixes alphabets</span>
                  <span className="text-text-muted">in line {word.line}</span>
                </div>
                <p className="mt-1.5 mb-0 text-text-muted">
                  {word.note}. Letters of different alphabets can look the same, so the word may not be the one it seems to be.
                </p>
              </li>
            ))}
          </ul>
        </>
      )}

      {found && (
        <>
          <h2 className="mt-6 mb-1.5 text-sm font-normal text-text-muted">Cleaned copy</h2>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <CopyButton text={cleaned.text} label="Copy cleaned text" disabled={changes === 0} />
            <Checkbox label="Turn unusual spaces into normal ones" checked={spaces} onChange={setSpaces} />
          </div>
          <p className="mt-2 mb-0 text-sm text-text-muted">
            {changes === 0
              ? 'There is nothing to clean in this text.'
              : `The copy ${willDo.join(' and ')}. Letters of another alphabet and other visible characters stay as they are.`}
          </p>

          <div className="mt-6 mb-1.5 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
            <h2 className="m-0 text-sm font-normal text-text-muted">
              Every character
              {rows.length > SHOWN_ROWS && ` (the first ${SHOWN_ROWS.toLocaleString('en-US')} of ${rows.length.toLocaleString('en-US')})`}
            </h2>
            <Checkbox label="Only the flagged ones" checked={onlyFlagged} onChange={setFlaggedChoice} />
          </div>
          <div className="overflow-hidden rounded-lg border border-border bg-surface">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-text-muted">
                  <th className="px-2 py-2 text-right font-normal sm:px-3">No.</th>
                  <th className="px-2 py-2 font-normal sm:px-3">Character</th>
                  <th className="px-2 py-2 font-normal sm:px-3">Code point</th>
                  <th className="px-2 py-2 font-normal sm:px-3">UTF-8 bytes</th>
                  <th className="hidden px-3 py-2 font-normal sm:table-cell">Category</th>
                  <th className="hidden px-3 py-2 font-normal sm:table-cell">Script</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, SHOWN_ROWS).map((char) => {
                  const kin = describe(char.code)
                  const odd = char.flag || mixedAt.has(char.index)
                  return (
                    <tr key={char.index} className={`border-b border-border last:border-b-0 ${char.flag ? 'bg-danger/10' : odd ? 'bg-notice/10' : ''}`}>
                      <td className="px-2 py-1.5 text-right align-top text-xs text-text-muted sm:px-3">{char.index + 1}</td>
                      <td className="px-2 py-1.5 align-top font-mono sm:px-3">
                        <Shape char={char} />
                      </td>
                      <td className="px-2 py-1.5 align-top font-mono text-[13px] sm:px-3">
                        {codePoint(char.code)}
                        {/* On a phone the two last columns move under this one. */}
                        <span className="block font-display text-xs text-text-muted sm:hidden">
                          {kin.category}, {kin.script}
                        </span>
                      </td>
                      <td className="px-2 py-1.5 align-top font-mono text-[13px] sm:px-3">{utf8Hex(char.text) || <span className="font-display text-xs text-text-muted">none</span>}</td>
                      <td className="hidden px-3 py-1.5 align-top sm:table-cell">{kin.category}</td>
                      <td className="hidden px-3 py-1.5 align-top sm:table-cell">{kin.script}</td>
                    </tr>
                  )
                })}
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-3 py-2 text-text-muted">
                      No character of this text is flagged.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      <Explanation lead="Some characters show nothing and still are part of a text; this page lists every character and flags those.">
        <p className="m-0">
          Such a character can be a zero-width space inside a word, a control that
          turns the reading direction so that code or a file name is shown in another order than it is stored, or
          invisible tags that spell out a message. A word can also be written with letters of two alphabets that look
          the same, which is how a look-alike of a well-known domain is made.
        </p>
        <p className="m-0">
          Not everything invisible is suspicious. The joiners inside an emoji, in Persian and in Indian scripts are part
          of normal writing and are left alone, and the cleaned copy keeps them. A flagged space or a private-use
          character is often harmless too: the page says what is there, the judgement is yours.
        </p>
        <p className="m-0">
          Two things are left out, because they need large tables of data: the names of all characters (only the
          flagged ones are named), and look-alikes within one alphabet or among symbols, such as the digit 1 and a
          small L. What a character is comes from your browser’s own Unicode data, so a very new character may show as
          unassigned in an older browser.
        </p>
      </Explanation>
    </>
  )
}
