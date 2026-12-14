import type { Mark } from '../lib/notation'
import { Choice } from './Choice'

const OPTIONS: { value: Mark; label: string }[] = [
  { value: 'point', label: '1,234.5' },
  { value: 'comma', label: '1.234,5' },
]

/** The choice of how numbers are written, for every tool that reads or
 * writes a number with a decimal part: the same words and the same two
 * examples everywhere. The tool keeps the choice and starts it with
 * `localMark()`. */
export function MarkChoice({ value, onChange }: { value: Mark; onChange: (mark: Mark) => void }) {
  return <Choice legend="Numbers written as" name="mark" options={OPTIONS} value={value} onChange={onChange} />
}
