import { useState } from 'react'
import { Button } from '../components/Button'
import { Checkbox } from '../components/Checkbox'
import { Choice } from '../components/Choice'
import { CopyButton } from '../components/CopyButton'
import { NumberField } from '../components/NumberField'
import { TextBox } from '../components/TextBox'
import { lines, pick, randomInts, shuffle } from '../lib/random'

type Mode = 'number' | 'dice' | 'pick' | 'shuffle'

const MODES: { value: Mode; label: string }[] = [
  { value: 'number', label: 'Number' },
  { value: 'dice', label: 'Dice' },
  { value: 'pick', label: 'Pick from a list' },
  { value: 'shuffle', label: 'Shuffle a list' },
]

const DICE = [4, 6, 8, 10, 12, 20, 100]
const MAX_COUNT = 1000
const MAX_DICE = 100

const FIELD = 'rounded-lg border border-border bg-surface px-3 py-2 text-text'

/** A whole number as typed, or null while the field holds something else. */
function whole(text: string): number | null {
  const value = Number(text.trim())
  return /^[+-]?\d+$/.test(text.trim()) && Number.isSafeInteger(value) ? value : null
}

function CountField({ label, max, value, onChange }: { label: string; max: number; value: number; onChange: (value: number) => void }) {
  return <NumberField label={label} min={1} max={max} value={value} onChange={onChange} />
}

/** The result of a draw: the values, and a line about them where one helps. */
interface Result {
  values: string[]
  note?: string
}

export function RandomTool() {
  const [mode, setMode] = useState<Mode>('number')
  const [result, setResult] = useState<Result | null>(null)

  const [min, setMin] = useState('1')
  const [max, setMax] = useState('100')
  const [count, setCount] = useState(1)
  const [repeats, setRepeats] = useState(true)

  const [sides, setSides] = useState(6)
  const [dice, setDice] = useState(2)

  const [list, setList] = useState('')
  const [pickCount, setPickCount] = useState(1)
  const [pickRepeats, setPickRepeats] = useState(false)

  const low = whole(min)
  const high = whole(max)
  const entries = lines(list)
  const rangeError =
    low === null || high === null
      ? 'Both ends must be whole numbers.'
      : high < low
        ? 'The second number must not be below the first.'
        : high - low >= 2 ** 53
          ? 'The range is too large.'
          : ''
  const usesList = mode === 'pick' || mode === 'shuffle'
  const ready = mode === 'number' ? rangeError === '' : mode === 'dice' ? true : entries.length > 0

  function draw() {
    if (mode === 'number' && low !== null && high !== null) {
      const values = randomInts(low, high, count, repeats)
      const short = values.length < count
      setResult({
        values: values.map(String),
        note: short ? `The range has only ${values.length} different numbers.` : undefined,
      })
    } else if (mode === 'dice') {
      const values = randomInts(1, sides, dice)
      const sum = values.reduce((a, b) => a + b, 0)
      setResult({ values: values.map(String), note: values.length > 1 ? `Sum: ${sum}` : undefined })
    } else if (mode === 'pick') {
      const values = pick(entries, pickCount, pickRepeats)
      const short = values.length < pickCount
      setResult({ values, note: short ? `The list has only ${values.length} entries.` : undefined })
    } else if (mode === 'shuffle') {
      setResult({ values: shuffle(entries) })
    }
  }

  const text = result?.values.join('\n') ?? ''
  // Numbers and dice read best side by side; list entries can be long.
  const inline = mode === 'number' || mode === 'dice'

  return (
    <>
      <Choice
        legend="What to draw"
        name="mode"
        options={MODES}
        value={mode}
        onChange={(next) => {
          setMode(next)
          setResult(null)
        }}
      />

      <div className="mt-4">
        {mode === 'number' && (
          <>
            <div className="flex flex-wrap items-end gap-4">
              <label className="block">
                <span className="mb-1.5 block text-sm text-text-muted">From</span>
                <input
                  inputMode="numeric"
                  value={min}
                  onChange={(e) => setMin(e.target.value)}
                  aria-invalid={rangeError ? true : undefined}
                  className={`w-36 ${FIELD}`}
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-sm text-text-muted">To (included)</span>
                <input
                  inputMode="numeric"
                  value={max}
                  onChange={(e) => setMax(e.target.value)}
                  aria-invalid={rangeError ? true : undefined}
                  className={`w-36 ${FIELD}`}
                />
              </label>
              <CountField label={`How many (up to ${MAX_COUNT})`} max={MAX_COUNT} value={count} onChange={setCount} />
              {count > 1 && <Checkbox className="py-2" label="A number may come up twice" checked={repeats} onChange={setRepeats} />}
            </div>
            <p role="alert" className="mt-1.5 mb-0 min-h-5 text-sm text-danger">
              {rangeError}
            </p>
          </>
        )}

        {mode === 'dice' && (
          <div className="flex flex-wrap items-end gap-4">
            <Choice
              legend="Sides"
              name="sides"
              options={DICE.map((d) => ({ value: String(d), label: `d${d}` }))}
              value={String(sides)}
              onChange={(next) => setSides(Number(next))}
            />
            <CountField label={`Dice (up to ${MAX_DICE})`} max={MAX_DICE} value={dice} onChange={setDice} />
          </div>
        )}

        {usesList && (
          <>
            <TextBox
              label={`Your list, one entry per line${entries.length ? ` (${entries.length} entries)` : ''}`}
              value={list}
              onChange={setList}
              rows={8}
              placeholder={'Ada\nGrace\nLinus'}
            />
            {mode === 'pick' && (
              <div className="flex flex-wrap items-end gap-4">
                <CountField
                  label={`How many (up to ${MAX_COUNT})`}
                  max={MAX_COUNT}
                  value={pickCount}
                  onChange={setPickCount}
                />
                {pickCount > 1 && (
                  <Checkbox className="py-2" label="An entry may be picked twice" checked={pickRepeats} onChange={setPickRepeats} />
                )}
              </div>
            )}
          </>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button variant="primary" onClick={draw} disabled={!ready}>
          {mode === 'dice' ? 'Roll' : mode === 'shuffle' ? 'Shuffle' : mode === 'pick' ? 'Pick' : 'Draw'}
        </Button>
        <CopyButton text={text} label={result && result.values.length > 1 ? 'Copy all' : 'Copy'} />
      </div>

      <output
        aria-label="Result"
        className={`mt-6 block max-h-96 min-h-14 overflow-y-auto rounded-lg border border-border bg-surface p-3 font-mono text-text sm:p-4 ${
          inline && result && result.values.length <= 10 ? 'text-2xl' : 'text-base'
        }`}
      >
        {result &&
          (inline ? (
            <span className="flex flex-wrap gap-x-4 gap-y-1">
              {result.values.map((value, i) => (
                <span key={i}>{value}</span>
              ))}
            </span>
          ) : (
            <ol className="m-0 list-decimal pl-8 break-words">
              {result.values.map((value, i) => (
                <li key={i}>{value}</li>
              ))}
            </ol>
          ))}
      </output>
      <p role="status" className="mt-2 mb-0 min-h-5 text-sm text-text-muted">
        {result?.note}
      </p>

      <div className="mt-8 max-w-2xl space-y-3 text-sm text-text-muted">
        <p>
          Every draw uses your browser’s secure random number generator (<code>crypto.getRandomValues</code>) and
          happens on this page. Your list and the results are not sent or stored anywhere.
        </p>
        <p>
          Every number, face, entry and order is equally likely. A random number that does not fit the choice evenly
          is thrown away and drawn again, instead of being squeezed in, which would favour some results.
        </p>
      </div>
    </>
  )
}
