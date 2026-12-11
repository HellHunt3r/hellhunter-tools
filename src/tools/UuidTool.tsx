import { useState } from 'react'
import { Actions } from '../components/Actions'
import { Button } from '../components/Button'
import { Checkbox } from '../components/Checkbox'
import { Choice } from '../components/Choice'
import { CopyButton } from '../components/CopyButton'
import { Explanation } from '../components/Explanation'
import { NumberField } from '../components/NumberField'
import { generateIds, MAX_COUNT, type IdKind } from '../lib/ids'

const KINDS: { kind: IdKind; label: string; note: string }[] = [
  { kind: 'uuid4', label: 'UUID v4', note: 'Fully random. The usual choice.' },
  { kind: 'uuid7', label: 'UUID v7', note: 'Starts with the current time, so newer values sort after older ones.' },
  { kind: 'ulid', label: 'ULID', note: 'Like UUID v7, written as 26 letters and digits.' },
]

export function UuidTool() {
  const [kind, setKind] = useState<IdKind>('uuid4')
  const [count, setCount] = useState(1)
  const [upper, setUpper] = useState(false)
  const [ids, setIds] = useState(() => generateIds('uuid4', 1))

  // A ULID is upper case by definition; the switch is for UUIDs.
  const shown = kind === 'ulid' || !upper ? ids : ids.map((id) => id.toUpperCase())
  const text = shown.join('\n')

  function generate(nextKind: IdKind = kind, nextCount: number = count) {
    setIds(generateIds(nextKind, nextCount))
  }

  function download() {
    const url = URL.createObjectURL(new Blob([text + '\n'], { type: 'text/plain' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `${kind}.txt`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <>
      <div className="flex flex-wrap items-end gap-4">
        <Choice
          legend="Kind"
          name="kind"
          options={KINDS.map((k) => ({ value: k.kind, label: k.label }))}
          value={kind}
          onChange={(next) => {
            setKind(next)
            generate(next)
          }}
        />

        <NumberField
          label={`How many (up to ${MAX_COUNT})`}
          min={1}
          max={MAX_COUNT}
          value={count}
          onChange={(next) => {
            setCount(next)
            generate(kind, next)
          }}
        />

        {kind !== 'ulid' && (
          <Checkbox label="Upper case" checked={upper} onChange={setUpper} className="py-2" />
        )}
      </div>

      <p className="mt-3 mb-4 text-sm text-text-muted">{KINDS.find((k) => k.kind === kind)?.note}</p>

      <textarea
        readOnly
        aria-label="Generated values"
        value={text}
        rows={Math.min(12, Math.max(1, shown.length))}
        onFocus={(e) => e.target.select()}
        wrap="off"
        className="block w-full resize-y overflow-x-auto rounded-lg border border-border bg-surface p-3 font-mono text-[13px] text-text sm:p-4 sm:text-base"
      />

      <Actions className="mt-4">
        <Button variant="primary" onClick={() => generate()}>
          Generate new
        </Button>
        <Button onClick={download}>Download as text</Button>
        <CopyButton text={text} label={shown.length > 1 ? 'Copy all' : 'Copy'} />
      </Actions>

      <Explanation
        lead={
          <>
            The values come from your browser’s secure random number generator (<code>crypto.getRandomValues</code>).
          </>
        }
      />
    </>
  )
}
