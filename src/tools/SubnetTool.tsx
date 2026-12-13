import { useRef, useState, type RefObject } from 'react'
import { Actions } from '../components/Actions'
import { Button } from '../components/Button'
import { Choice } from '../components/Choice'
import { CopyButton } from '../components/CopyButton'
import { Explanation } from '../components/Explanation'
import { useFocusOnFinePointer } from '../components/hooks'
import { fieldClass } from '../components/styles'
import { NumberField } from '../components/NumberField'
import { StatusLine } from '../components/StatusLine'
import { BITS } from '../lib/ip'
import { contains, formatCount, NETMASKS, prefixForHosts, spanning, subnet, type Containment, type Subnet } from '../lib/subnet'

/** The three calculators of the page. One is shown at a time. */
type Mode = 'details' | 'contains' | 'spanning'

const MODES: { value: Mode; label: string }[] = [
  { value: 'details', label: 'Network details' },
  { value: 'contains', label: 'Is an address in a network?' },
  { value: 'spanning', label: 'Smallest network for two addresses' },
]

/** The one sentence shown after each calculator. */
const LEADS: Record<Mode, string> = {
  details: 'The prefix says how many leading bits of the address name the network; the rest number the addresses in it.',
  contains: 'Enter an address and a network to see whether the network contains it, for a firewall rule or an allow list.',
  spanning:
    'Enter two addresses to find the smallest network that contains both, for a route or a firewall rule that has to cover them.',
}

const EXAMPLES = ['192.168.1.10/24', '10.20.30.40/255.255.240.0', '2001:db8:abcd:12::1/64']

type Row = [label: string, value: string | undefined]

/** The rows of the result, in reading order; rows without a value are left out. */
function detailRows(net: Subnet): Row[] {
  const v4 = net.family === 4
  return [
    ['Network', net.cidr],
    ['Address', net.address],
    ['Address, written out', net.expandedAddress],
    ['Netmask', net.netmask],
    ['Wildcard mask', net.wildcard],
    ['Network address', net.network],
    ['Network address, written out', net.expandedNetwork],
    [v4 ? 'Broadcast address' : 'Last address', v4 ? net.broadcast : net.last],
    ['First usable address', net.firstHost],
    ['Last usable address', net.lastHost],
    [v4 ? 'Usable addresses' : 'Addresses', formatCount(net.hosts)],
    ['Addresses in total', v4 && net.hosts !== net.total ? formatCount(net.total) : undefined],
    ['Kind of range', net.kind ?? undefined],
  ]
}

function spanningRows(net: Subnet): Row[] {
  return [
    ['Network', net.cidr],
    ['Netmask', net.netmask],
    ['Network address', net.network],
    [net.family === 4 ? 'Broadcast address' : 'Last address', net.last],
    ['Addresses in total', formatCount(net.total)],
  ]
}

const present = (rows: Row[]) => rows.filter((row): row is [string, string] => row[1] !== undefined)

/** The rows shown while there is no result: the labels of an IPv4 result,
 * so the page says what it will work out before anything is typed. */
const empty = (labels: string[]) => labels.map((label): Shown => [label, null])

const NO_DETAILS = empty([
  'Network',
  'Address',
  'Netmask',
  'Wildcard mask',
  'Network address',
  'Broadcast address',
  'First usable address',
  'Last usable address',
  'Usable addresses',
  'Addresses in total',
  'Kind of range',
])

const NO_SPANNING = empty(['Network', 'Netmask', 'Network address', 'Broadcast address', 'Addresses in total'])

/** A row as it is shown; null while there is no value for it yet. */
type Shown = [label: string, value: string | null]

/** A result as rows, each with its own Copy button. The button's cell keeps
 * room for "Copied", so the value beside it does not wrap anew when the
 * word appears. A row without a value shows a dash and no button, at the
 * height it has with one: nothing there looks like a result or can be
 * copied by mistake, and nothing moves when the values arrive. */
function Rows({ rows, className }: { rows: Shown[]; className: string }) {
  return (
    <dl className={`mb-0 overflow-hidden rounded-lg border border-border ${className}`}>
      {rows.map(([label, value]) => (
        <div
          key={label}
          className="grid grid-cols-[1fr_auto] items-center gap-x-4 border-b border-border bg-surface px-3 py-2 last:border-b-0 sm:grid-cols-[14rem_1fr_auto]"
        >
          <dt className="text-sm text-text-muted">{label}</dt>
          {value === null ? (
            <dd className="col-start-1 m-0 text-sm text-text-muted sm:col-start-2">–</dd>
          ) : (
            <dd className="col-start-1 m-0 font-mono text-[13px] break-all sm:col-start-2 sm:text-sm">{value}</dd>
          )}
          <dd className="col-start-2 row-span-2 row-start-1 m-0 min-h-9.5 min-w-34 max-sm:min-h-11 sm:col-start-3 sm:row-span-1">
            {value !== null && <CopyButton text={value} />}
          </dd>
        </div>
      ))}
    </dl>
  )
}

export function SubnetTool() {
  const mainField = useFocusOnFinePointer<HTMLInputElement>()
  const choice = useRef<HTMLDivElement>(null)
  const [mode, setMode] = useState<Mode>('details')

  // What is typed into each calculator is kept here, so that switching to
  // another one and back loses nothing.
  const [input, setInput] = useState('')
  const [wanted, setWanted] = useState('')
  const [address, setAddress] = useState('')
  const [network, setNetwork] = useState('')
  const [first, setFirst] = useState('')
  const [second, setSecond] = useState('')

  const result = input.trim() === '' ? null : subnet(input)
  const net = result?.ok ? result.value : null

  /** Shows another calculator after a button of this one was pressed. The
   * button goes away with its calculator, so the choice takes the focus:
   * the keyboard goes on from right above what has just appeared. */
  function open(next: Mode) {
    setMode(next)
    choice.current?.querySelectorAll<HTMLInputElement>('input[type=radio]')[MODES.findIndex((m) => m.value === next)]?.focus()
  }

  function showDetails(cidr: string) {
    setInput(cidr)
    open('details')
  }

  return (
    <>
      <div ref={choice} className="mb-5">
        <Choice legend="Calculator" name="calculator" options={MODES} value={mode} onChange={setMode} />
      </div>

      {mode === 'details' && (
        <Details
          mainField={mainField}
          input={input}
          setInput={setInput}
          wanted={wanted}
          setWanted={setWanted}
          result={result}
          onCheck={(cidr) => {
            setNetwork(cidr)
            open('contains')
          }}
        />
      )}
      {mode === 'contains' && (
        <Contains
          address={address}
          setAddress={setAddress}
          network={network}
          setNetwork={setNetwork}
          current={net?.cidr}
          onOpen={showDetails}
        />
      )}
      {mode === 'spanning' && (
        <Spanning first={first} setFirst={setFirst} second={second} setSecond={setSecond} onOpen={showDetails} />
      )}

      <Explanation lead={LEADS[mode]}>
        {mode !== 'details' && <p>{LEADS.details}</p>}
        <p>
          In IPv4 the first address of a network names it and the last is for broadcast, so neither is usable for a
          device; IPv6 has no such rule.
        </p>
      </Explanation>
    </>
  )
}

/** Everything about one network, from an address with a prefix or netmask. */
function Details({
  mainField,
  input,
  setInput,
  wanted,
  setWanted,
  result,
  onCheck,
}: {
  mainField: RefObject<HTMLInputElement | null>
  input: string
  setInput: (input: string) => void
  wanted: string
  setWanted: (wanted: string) => void
  result: ReturnType<typeof subnet> | null
  onCheck: (cidr: string) => void
}) {
  const net = result?.ok ? result.value : null
  const shown = net ? present(detailRows(net)) : []
  const asText = shown.map(([label, value]) => `${label}: ${value}`).join('\n')

  return (
    <>
      <label htmlFor="cidr" className="mb-1.5 block text-sm text-text-muted">
        Address with prefix or netmask
      </label>
      <input
        id="cidr"
        type="text"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        placeholder="For example 192.168.1.10/24 or 2001:db8::1/64"
        spellCheck={false}
        autoCorrect="off"
        autoCapitalize="off"
        autoComplete="off"
        ref={mainField}
        aria-invalid={result && !result.ok ? true : undefined}
        className={`block w-full ${fieldClass({ mono: true, error: Boolean(result && !result.ok) })}`}
      />
      <StatusLine error={result && !result.ok ? result.error : undefined} />

      <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-text-muted">
        <span>Try:</span>
        {EXAMPLES.map((example) => (
          <Button key={example} onClick={() => setInput(example)} className="px-3 py-1 font-mono font-normal">
            {example}
          </Button>
        ))}
      </div>

      <Size net={net} setInput={setInput} wanted={wanted} setWanted={setWanted} />
      <Rows rows={net ? shown : NO_DETAILS} className="mt-6" />
      {net?.note && <p className="mt-3 mb-0 text-sm text-text-muted">{net.note}</p>}
      <Actions className="mt-3">
        <CopyButton text={asText} label="Copy all" />
        <Button onClick={() => net && onCheck(net.cidr)} disabled={!net}>
          Check an address in this network
        </Button>
      </Actions>
    </>
  )
}

/** Prefix, netmask and device count are three ways to say the size of the
 * network. Changing one rewrites the input, so all of them stay in step.
 * Without a network to size, the box stands in its place, switched off,
 * and says what to do first. */
function Size({
  net,
  setInput,
  wanted,
  setWanted,
}: {
  net: Subnet | null
  setInput: (input: string) => void
  wanted: string
  setWanted: (wanted: string) => void
}) {
  const setPrefix = (prefix: number) => net && setInput(`${net.address}/${prefix}`)
  const wantedCount = /^\d+$/.test(wanted.trim()) ? BigInt(wanted.trim()) : null
  const wantedPrefix = net && wantedCount !== null ? prefixForHosts(net.family, wantedCount) : null
  const bits = BITS[net?.family ?? 4]

  return (
    <fieldset disabled={!net} className="mt-4 mb-0 min-w-0 rounded-lg border border-border p-3">
      <legend className="px-1 text-sm text-text-muted">Size of the network</legend>
      <div className="flex flex-wrap items-end gap-4">
        <NumberField
          label={`Prefix (0 to ${bits})`}
          min={0}
          max={bits}
          value={net ? net.prefix : null}
          onChange={setPrefix}
          decreaseLabel="Larger network"
          increaseLabel="Smaller network"
          mono
        />

        {net?.family !== 6 && (
          <div>
            <label htmlFor="netmask" className="mb-1.5 block text-sm text-text-muted">
              Netmask
            </label>
            <select
              id="netmask"
              value={net?.prefix ?? ''}
              onChange={(e) => setPrefix(Number(e.target.value))}
              className={`block ${fieldClass({ mono: true })}`}
            >
              {!net && <option value="">255.255.255.0 (/24)</option>}
              {NETMASKS.map((mask, prefix) => (
                <option key={mask} value={prefix}>
                  {mask} (/{prefix})
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label htmlFor="wanted" className="mb-1.5 block text-sm text-text-muted">
            Room for how many devices
          </label>
          <span className="flex items-center gap-2">
            <input
              id="wanted"
              type="text"
              inputMode="numeric"
              value={wanted}
              onChange={(e) => setWanted(e.target.value)}
              placeholder="For example 500"
              className={`w-36 ${fieldClass({ mono: true })}`}
            />
            <Button onClick={() => wantedPrefix !== null && setPrefix(wantedPrefix)} disabled={wantedPrefix === null}>
              {wantedPrefix === null ? 'Set prefix' : `Use /${wantedPrefix}`}
            </Button>
          </span>
        </div>
      </div>
      <p className="mt-2 mb-0 min-h-5 text-sm text-text-muted" role="status">
        {!net
          ? 'Enter an address above to set the size.'
          : wanted.trim() === ''
            ? ''
            : wantedCount === null
              ? 'Enter a whole number.'
              : wantedPrefix === null
                ? `No IPv${net.family} network has room for that many.`
                : `The smallest network with room for ${formatCount(wantedCount)} is a /${wantedPrefix}.`}
      </p>
    </fieldset>
  )
}

/** A labelled one-line field for an address or a network. */
function AddressField({
  id,
  label,
  value,
  onChange,
  placeholder,
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  placeholder: string
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm text-text-muted">
        {label}
      </label>
      <input
        id={id}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        spellCheck={false}
        autoCorrect="off"
        autoCapitalize="off"
        autoComplete="off"
        className={`block w-full ${fieldClass({ mono: true })}`}
      />
    </div>
  )
}

/** The answer in words. A network or broadcast address is in the range, but
 * a rule written for devices may not mean it, so it is said. */
function answer({ address, net, where }: Containment): { verdict: string; rest: string } {
  const range = net.total === 1n ? `is the single address ${net.network}` : `runs from ${net.network} to ${net.last}`
  switch (where) {
    case 'below':
      return { verdict: 'No', rest: `${address} is not in ${net.cidr}. It comes before the network, which ${range}.` }
    case 'above':
      return { verdict: 'No', rest: `${address} is not in ${net.cidr}. It comes after the network, which ${range}.` }
    case 'network':
      return { verdict: 'Yes', rest: `${address} is in ${net.cidr}. It is the network address, which no device can have.` }
    case 'broadcast':
      return { verdict: 'Yes', rest: `${address} is in ${net.cidr}. It is the broadcast address, which no device can have.` }
    case 'host':
      return { verdict: 'Yes', rest: `${address} is in ${net.cidr}, which ${range}.` }
  }
}

/** Whether an address lies in a network. `current` is the network that
 * "Network details" shows, offered right under the field it fills. */
function Contains({
  address,
  setAddress,
  network,
  setNetwork,
  current,
  onOpen,
}: {
  address: string
  setAddress: (address: string) => void
  network: string
  setNetwork: (network: string) => void
  current: string | undefined
  onOpen: (cidr: string) => void
}) {
  const result = address.trim() === '' || network.trim() === '' ? null : contains(address, network)
  const found = result?.ok ? result.value : null
  const said = found && answer(found)

  return (
    <>
      <div className="grid gap-x-4 gap-y-3 md:grid-cols-2">
        <AddressField id="in-address" label="Address" value={address} onChange={setAddress} placeholder="For example 192.168.1.77" />
        <div>
          <AddressField
            id="in-network"
            label="Network, with prefix or netmask"
            value={network}
            onChange={setNetwork}
            placeholder="For example 192.168.1.0/24"
          />
          {current && (
            <Actions className="mt-2">
              <Button onClick={() => setNetwork(current)} disabled={current === network.trim()}>
                Use <span className="font-mono font-normal">{current}</span>
              </Button>
            </Actions>
          )}
        </div>
      </div>
      <StatusLine error={result && !result.ok ? result.error : undefined} />

      {/* The box is there from the start and tall enough for a usual answer
          (two lines, four on a narrow screen), so the button under it stays
          where it is. */}
      <p role="status" className="mt-1 mb-0 flex min-h-20 items-center rounded-lg max-sm:min-h-30 border border-border bg-surface px-3 py-3 sm:px-4">
        {found && said ? (
          <span>
            <strong className={found.inside ? 'text-ok' : 'text-danger'}>{said.verdict}.</strong> {said.rest}
          </span>
        ) : (
          <span className="text-sm text-text-muted">The answer appears here.</span>
        )}
      </p>

      <Actions className="mt-3">
        <Button onClick={() => found && onOpen(found.net.cidr)} disabled={!found}>
          Show the network’s details
        </Button>
      </Actions>
    </>
  )
}

/** The smallest network that contains two addresses. */
function Spanning({
  first,
  setFirst,
  second,
  setSecond,
  onOpen,
}: {
  first: string
  setFirst: (first: string) => void
  second: string
  setSecond: (second: string) => void
  onOpen: (cidr: string) => void
}) {
  const result = first.trim() === '' || second.trim() === '' ? null : spanning(first, second)
  const net = result?.ok ? result.value : null
  return (
    <>
      <div className="grid gap-x-4 gap-y-3 md:grid-cols-2">
        <AddressField id="span-first" label="First address" value={first} onChange={setFirst} placeholder="For example 192.168.1.10" />
        <AddressField id="span-second" label="Second address" value={second} onChange={setSecond} placeholder="For example 192.168.2.10" />
      </div>
      <StatusLine
        error={result && !result.ok ? result.error : undefined}
        note={net ? undefined : 'The smallest network for both appears here.'}
      />

      <Rows rows={net ? present(spanningRows(net)) : NO_SPANNING} className="mt-2" />
      <Actions className="mt-3">
        <Button onClick={() => net && onOpen(net.cidr)} disabled={!net}>
          Show all details
        </Button>
      </Actions>
    </>
  )
}
