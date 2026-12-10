import { useEffect, useId, useMemo, useState, type ReactNode } from 'react'
import { Button } from '../components/Button'
import { Choice } from '../components/Choice'
import { CopyButton } from '../components/CopyButton'
import {
  dateToInstant,
  describeIn,
  formatOffset,
  formatUnix,
  fromNow,
  isoIn,
  localZone,
  offsetSeconds,
  parseUnix,
  plainIn,
  timeZones,
  UNITS,
  type Unit,
} from '../lib/time'

type UnitChoice = Unit | 'auto'

const UNIT_OPTIONS: { value: UnitChoice; label: string }[] = [
  { value: 'auto', label: 'Automatic' },
  ...UNITS.map((u) => ({ value: u.unit, label: u.label })),
]

const FIELD = 'block w-full rounded-lg border bg-surface px-3 py-2 font-mono text-sm text-text placeholder:text-text-muted'

/** A one-line field with its label and, below it, an error or a note. The
 * line below is always there, so a message does not move the page. */
function Field({
  label,
  value,
  onChange,
  placeholder,
  inputMode,
  error,
  note,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder: string
  inputMode?: 'decimal' | 'text'
  error?: string
  note?: string
}) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm text-text-muted">
        {label}
      </label>
      <input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        inputMode={inputMode}
        spellCheck={false}
        autoCorrect="off"
        autoCapitalize="off"
        autoComplete="off"
        aria-invalid={error ? true : undefined}
        className={`${FIELD} ${error ? 'border-danger' : 'border-border'}`}
      />
      <p role="alert" className="mt-1.5 mb-0 text-sm text-danger empty:hidden">
        {error}
      </p>
      <p role="status" className={`mt-1.5 mb-0 min-h-5 text-sm text-text-muted ${error ? 'hidden' : ''}`}>
        {note}
      </p>
    </div>
  )
}

function ZoneSelect({
  label,
  value,
  onChange,
  zones,
  empty,
}: {
  label: string
  value: string
  onChange: (zone: string) => void
  zones: string[]
  /** The text of a first entry that chooses no zone. */
  empty?: string
}) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm text-text-muted">
        {label}
      </label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={`${FIELD} border-border`}>
        {empty && <option value="">{empty}</option>}
        {zones.map((zone) => (
          <option key={zone} value={zone}>
            {zone}
          </option>
        ))}
      </select>
    </div>
  )
}

function Row({ label, value, detail, copy = true }: { label: ReactNode; value: string; detail?: string; copy?: boolean }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border px-3 py-3 first:border-t-0 sm:px-4">
      <div className="min-w-0">
        <dt className="text-sm text-text-muted">{label}</dt>
        <dd className="m-0 font-mono break-all text-text">{value}</dd>
        {detail && <dd className="m-0 text-sm text-text-muted">{detail}</dd>}
      </div>
      {copy && <CopyButton text={value} />}
    </div>
  )
}

/** What was typed last, and in which field. The other field and every
 * result follow from it, so the two fields can never disagree. */
interface Typed {
  side: 'unix' | 'date'
  text: string
}

const seconds = (ms: number) => Math.floor(ms / 1000)

export function TimeTool() {
  const zones = useMemo(() => {
    const all = timeZones()
    const local = localZone()
    // A device can be set to a zone under a name the list does not use.
    return all.includes(local) ? all : [...all, local]
  }, [])

  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  const [unit, setUnit] = useState<UnitChoice>('auto')
  const [zone, setZone] = useState(localZone)
  const [other, setOther] = useState('')
  const [typed, setTyped] = useState<Typed>(() => ({ side: 'unix', text: String(seconds(Date.now())) }))

  const unix = typed.side === 'unix' ? parseUnix(typed.text, unit) : null
  const date = typed.side === 'date' ? dateToInstant(typed.text, zone) : null
  const empty = typed.text.trim() === ''
  const ms = unix?.ok ? unix.value.ms : date?.ok ? date.value.ms : null

  // Written back in the unit chosen. Left to the page, that is seconds,
  // or milliseconds for a moment that is not on a whole second.
  const outUnit: Unit = unit !== 'auto' ? unit : ms !== null && ms % 1000 !== 0 ? 'ms' : 's'
  const unixText = typed.side === 'unix' ? typed.text : ms === null ? '' : formatUnix(ms, outUnit)
  const dateText = typed.side === 'date' ? typed.text : ms === null ? '' : plainIn(ms, zone)

  const unixError = unix && !unix.ok && !empty ? unix.error : undefined
  const dateError = date && !date.ok && !empty ? date.error : undefined

  const unitLabel = (u: Unit) => UNITS.find((entry) => entry.unit === u)!.label.toLowerCase()
  const unixNote = unix?.ok && unit === 'auto' ? `Read as ${unitLabel(unix.value.unit)}.` : undefined

  let dateNote: string | undefined
  if (date?.ok) {
    const reading = date.value
    const shown = (at: number) => `${plainIn(at, zone).slice(11)} ${formatOffset(offsetSeconds(at, zone))}`
    if (reading.how === 'offset') {
      dateNote = 'Read with the offset you wrote, not with the time zone.'
    } else if (reading.how === 'gap') {
      dateNote = `This time did not exist in ${zone}: the clocks were put forward over it. Read as ${shown(reading.ms)}.`
    } else if (reading.how === 'twice') {
      dateNote = `This time came twice in ${zone}: the clocks were put back. Read as the first, ${shown(reading.ms)}. For the second, add ${formatOffset(offsetSeconds(reading.later, zone))} to the time.`
    }
  }

  const nowUnit: Unit = unit === 'auto' ? 's' : unit
  const nowText = formatUnix(seconds(now) * 1000, nowUnit)

  function zoneRow(name: string, label: ReactNode) {
    if (ms === null) return null
    const { weekday, zoneName } = describeIn(ms, name)
    return <Row label={label} value={isoIn(ms, name)} detail={`${weekday}, ${zoneName}`} />
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-border bg-surface px-3 py-3 sm:px-4">
        <div className="mr-auto">
          <div className="text-sm text-text-muted">Unix time now, in {unitLabel(nowUnit)}</div>
          <div className="font-mono text-2xl text-text">{nowText}</div>
        </div>
        <CopyButton text={nowText} />
        <Button onClick={() => setTyped({ side: 'unix', text: nowText })}>Convert it</Button>
      </div>

      <Choice legend="Unit of the Unix time" name="unit" options={UNIT_OPTIONS} value={unit} onChange={setUnit} />

      <div className="mt-4 grid gap-x-4 gap-y-2 md:grid-cols-2">
        <Field
          label="Unix time"
          value={unixText}
          onChange={(text) => setTyped({ side: 'unix', text })}
          placeholder="1700000000"
          inputMode="decimal"
          error={unixError}
          note={unixNote}
        />
        <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
          <Field
            label="Date and time"
            value={dateText}
            onChange={(text) => setTyped({ side: 'date', text })}
            placeholder="2026-03-29 14:30:00"
            error={dateError}
          />
          <ZoneSelect label="Time zone" value={zone} onChange={setZone} zones={zones} />
        </div>
      </div>
      {/* Rare, so no line is kept free for it. */}
      <p role="status" className="mt-1 mb-0 max-w-3xl text-sm text-notice empty:hidden">
        {dateNote}
      </p>

      <dl aria-label="Result" className="mt-4 mb-0 min-h-14 rounded-lg border border-border bg-surface">
        {ms !== null && (
          <>
            <Row label="Unix time in seconds" value={formatUnix(ms, 's')} />
            <Row label="Unix time in milliseconds" value={formatUnix(ms, 'ms')} />
            {zoneRow('UTC', 'UTC')}
            {zone !== 'UTC' && zoneRow(zone, zone)}
            {other && other !== zone && other !== 'UTC' && zoneRow(other, other)}
            <Row label="From now" value={fromNow(ms, now)} copy={false} />
          </>
        )}
      </dl>

      <div className="mt-4 max-w-sm">
        <ZoneSelect label="Also show in" value={other} onChange={setOther} zones={zones} empty="No other time zone" />
      </div>

      <div className="mt-8 max-w-2xl space-y-3 text-sm text-text-muted">
        <p>
          Type in either field; the other one and the results follow. Unix time counts the seconds since 1 January
          1970, 00:00 UTC, and is the same everywhere: only the date written next to it depends on the time zone. On
          “Automatic”, a number of up to 11 digits is read as seconds, up to 14 as milliseconds, up to 17 as
          microseconds and a longer one as nanoseconds. What is finer than a millisecond is dropped.
        </p>
        <p>
          A date may carry its own offset, such as <code>2026-03-29T14:30:00+02:00</code> or a <code>Z</code> for
          UTC; then the offset is used and the time zone is not. To convert between two time zones, write the time
          in the first and choose the second under “Also show in”.
        </p>
        <p>
          Where a time zone changes its clocks, one hour a year does not exist and one comes twice. The page says so
          when your time falls into one of them. The rules for every time zone, past and future, come from your
          browser, so a date many years ahead follows the rules known today. Leap seconds are not counted, as in
          Unix time itself. Everything is computed on this page and nothing is sent or stored anywhere.
        </p>
      </div>
    </>
  )
}
