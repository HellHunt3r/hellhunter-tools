import { SelectField } from './Field'

/** A choice of time zone; `empty` is the text of a first entry that
 * chooses none. The zones are those of `zoneChoices` (src/lib/time.ts). */
export function ZoneSelect({
  label,
  value,
  onChange,
  zones,
  empty,
  className,
}: {
  label: string
  value: string
  onChange: (zone: string) => void
  zones: string[]
  empty?: string
  className?: string
}) {
  const options = [...(empty ? [{ value: '', label: empty }] : []), ...zones.map((zone) => ({ value: zone, label: zone }))]
  return <SelectField mono label={label} value={value} onChange={onChange} options={options} className={className} />
}
