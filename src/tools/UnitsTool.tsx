import { useState } from 'react'
import { Choice } from '../components/Choice'
import { CopyButton } from '../components/CopyButton'
import { Explanation } from '../components/Explanation'
import { SelectField, TextField } from '../components/Field'
import { MarkChoice } from '../components/MarkChoice'
import { localMark, type Mark } from '../lib/notation'
import { convert, isGrouped, kindOf, KINDS, transferTime, unitsOf, type KindId, type Unit } from '../lib/units'

type Mode = 'size' | 'rate' | 'time' | 'other'

const MODE_OPTIONS: { value: Mode; label: string }[] = [
  { value: 'size', label: 'Data size' },
  { value: 'rate', label: 'Data rate' },
  { value: 'time', label: 'Transfer time' },
  { value: 'other', label: 'Other units' },
]

type OtherKind = Exclude<KindId, 'size' | 'rate'>

const OTHER_OPTIONS = KINDS.filter((kind) => kind.id !== 'size' && kind.id !== 'rate').map((kind) => ({
  value: kind.id as OtherKind,
  label: kind.label,
}))

const symbols = (kind: KindId) => unitsOf(kind).map((u) => ({ value: u.id, label: u.symbol }))
const SIZE_UNITS = symbols('size')
const RATE_UNITS = symbols('rate')

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
/** "Mebibytes (MiB)"; a unit that is its own symbol stands alone. */
const fieldLabel = (unit: Unit) => (unit.name === unit.symbol ? capital(unit.name) : `${capital(unit.name)} (${unit.symbol})`)

/** What was typed last, and in which field. Every other field follows from
 * it, so the fields can never disagree. */
interface Typed {
  unit: string
  text: string
}

/** Says how a grouped amount was read, as that is where the two notations
 * part: 1.000 is one in the first and a thousand in the second. */
function readAs(kind: KindId, unit: string, text: string, mark: Mark): string | undefined {
  if (!isGrouped(text, mark)) return undefined
  const result = convert(kind, unit, text, mark)
  return result.ok && result.value ? `Read as ${result.value[unit]}.` : undefined
}

/** Every unit of a kind as a field of its own. */
function Fields({
  kind,
  mark,
  typed,
  onType,
}: {
  kind: KindId
  mark: Mark
  typed: Typed | undefined
  onType: (typed: Typed) => void
}) {
  const result = typed ? convert(kind, typed.unit, typed.text, mark) : null
  const values = result?.ok ? result.value : null
  const error = result && !result.ok ? result.error : undefined

  return (
    <div className="grid gap-x-6 gap-y-2 md:grid-cols-2">
      {kindOf(kind).groups.map((group) => (
        <fieldset key={group.title} className={`m-0 min-w-0 border-0 p-0 ${group.wide ? 'md:col-span-2' : ''}`}>
          <legend className="mb-2 p-0 text-sm font-semibold text-text">{group.title}</legend>
          <div className={`grid gap-x-6 ${group.wide ? 'md:grid-cols-2' : ''}`}>
            {group.units.map((unit) => {
              const mine = typed?.unit === unit.id
              return (
                <TextField
                  key={unit.id}
                  mono
                  label={fieldLabel(unit)}
                  value={mine ? typed.text : (values?.[unit.id] ?? '')}
                  onChange={(text) => onType({ unit: unit.id, text })}
                  inputMode="decimal"
                  error={mine ? error : undefined}
                  note={mine ? readAs(kind, unit.id, typed.text, mark) : undefined}
                />
              )
            })}
          </div>
        </fieldset>
      ))}
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border px-3 py-3 first:border-t-0 sm:px-4">
      <div className="min-w-0">
        <dt className="text-sm text-text-muted">{label}</dt>
        <dd className="m-0 font-mono break-all text-text">{value}</dd>
      </div>
      <CopyButton text={value} />
    </div>
  )
}

function TransferTime({ mark }: { mark: Mark }) {
  const [size, setSize] = useState('')
  const [sizeUnit, setSizeUnit] = useState('GB')
  const [rate, setRate] = useState('')
  const [rateUnit, setRateUnit] = useState('Mbit/s')

  const result = transferTime(size, sizeUnit, rate, rateUnit, mark)
  const time = result.ok ? result.value : null
  const wrong = result.ok ? null : result.error

  return (
    <>
      <div className="grid gap-x-6 gap-y-2 md:grid-cols-2">
        <div className="grid grid-cols-[1fr_auto] gap-x-3">
          <TextField
            mono
            label="Size"
            value={size}
            onChange={setSize}
            placeholder={mark === 'point' ? 'For example 4.7' : 'For example 4,7'}
            inputMode="decimal"
            error={wrong?.side === 'size' ? wrong.message : undefined}
            note={readAs('size', sizeUnit, size, mark)}
          />
          <SelectField label="Unit of the size" value={sizeUnit} onChange={setSizeUnit} options={SIZE_UNITS} />
        </div>
        <div className="grid grid-cols-[1fr_auto] gap-x-3">
          <TextField
            mono
            label="Rate"
            value={rate}
            onChange={setRate}
            placeholder="For example 50"
            inputMode="decimal"
            error={wrong?.side === 'rate' ? wrong.message : undefined}
            note={readAs('rate', rateUnit, rate, mark)}
          />
          <SelectField label="Unit of the rate" value={rateUnit} onChange={setRateUnit} options={RATE_UNITS} />
        </div>
      </div>

      {time === null ? (
        <p className="mt-2 mb-0 flex min-h-14 items-center rounded-lg border border-border bg-surface px-3 text-sm text-text-muted sm:px-4">
          The time the transfer takes appears here.
        </p>
      ) : (
        <dl aria-label="Result" className="mt-2 mb-0 min-h-14 rounded-lg border border-border bg-surface">
          <Row label="Time" value={time.words} />
          <Row label="In seconds" value={time.seconds} />
        </dl>
      )}
    </>
  )
}

export function UnitsTool() {
  const [mode, setMode] = useState<Mode>('size')
  const [other, setOther] = useState<OtherKind>('length')
  const [mark, setMark] = useState<Mark>(localMark)
  // One for each kind, so a kind is as it was left when you come back to it.
  const [typed, setTyped] = useState<Partial<Record<KindId, Typed>>>({})

  const kind: KindId | null = mode === 'time' ? null : mode === 'other' ? other : mode

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end gap-x-6 gap-y-4">
        <Choice legend="Convert" name="mode" options={MODE_OPTIONS} value={mode} onChange={setMode} />
        <MarkChoice value={mark} onChange={setMark} />
        {mode === 'other' && <SelectField label="Kind" value={other} onChange={setOther} options={OTHER_OPTIONS} width="block w-44" />}
      </div>

      {kind === null ? (
        <TransferTime mark={mark} />
      ) : (
        <Fields key={kind} kind={kind} mark={mark} typed={typed[kind]} onType={(next) => setTyped((all) => ({ ...all, [kind]: next }))} />
      )}

      <Explanation
        lead={
          kind === null
            ? 'Give a size and a rate; the time follows.'
            : 'Type in any field; the others follow.'
        }
      >
        <p>
          A kilobyte (kB) is 1000 bytes, a megabyte (MB) 1000 kilobytes, and so on: the decimal units, which disk
          makers and network providers use. A kibibyte (KiB) is 1024 bytes and a mebibyte (MiB) 1024 kibibytes: the
          binary units, which memory is counted in. The gap grows with the size, from 2.4% at the kilobyte to 10% at
          the terabyte.
        </p>
        <p>
          Windows counts in binary units but writes the decimal names, so a disk sold as 500 GB is shown as 465 GB:
          those are 465.66 GiB. macOS counts in decimal units.
        </p>
        <p>
          Connections are sold in bits a second, downloads are shown in bytes a second, and a byte is 8 bits: a
          line of 100 Mbit/s brings 12.5 MB a second at best. The transfer time is the size divided by the rate,
          without the losses of a real connection.
        </p>
        <p>
          The sums are exact, with the units as they are defined (an inch is 2.54 cm, a pound 453.59237 g). An
          answer that does not end is rounded to twelve digits.
        </p>
        <p>
          Numbers are written in one of two ways. With a point as the decimal mark and commas between thousands, as
          in the United States and Britain, 1.000 is one and 1,000 a thousand. With a comma as the decimal mark and
          points between thousands, as in Germany and much of Europe, it is the other way round. The page starts
          with the way your browser writes numbers, and “Numbers written as” changes it. A space or an apostrophe
          between thousands is read in both. Answers are written without any sign between thousands, so that they
          can be copied anywhere.
        </p>
      </Explanation>
    </>
  )
}
