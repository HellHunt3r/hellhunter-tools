import { useState } from 'react'
import { Button } from '../components/Button'
import { CopyButton } from '../components/CopyButton'
import { NumberField } from '../components/NumberField'
import { BITS } from '../lib/ip'
import { formatCount, NETMASKS, prefixForHosts, spanning, subnet, type Subnet } from '../lib/subnet'

const EXAMPLES = ['192.168.1.10/24', '10.20.30.40/255.255.240.0', '2001:db8:abcd:12::1/64']

/** The rows of the result, in reading order; rows without a value are left out. */
function rows(net: Subnet): [string, string | undefined][] {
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

export function SubnetTool() {
  const [input, setInput] = useState('')
  const result = input.trim() === '' ? null : subnet(input)
  const net = result?.ok ? result.value : null
  const shown = net ? rows(net).filter((row): row is [string, string] => row[1] !== undefined) : []
  const asText = shown.map(([label, value]) => `${label}: ${value}`).join('\n')

  // Prefix, netmask and device count are three ways to say the size of the
  // network. Changing one rewrites the input, so all of them stay in step.
  const [wanted, setWanted] = useState('')
  const setPrefix = (prefix: number) => net && setInput(`${net.address}/${prefix}`)
  const wantedCount = /^\d+$/.test(wanted.trim()) ? BigInt(wanted.trim()) : null
  const wantedPrefix = net && wantedCount !== null ? prefixForHosts(net.family, wantedCount) : null
  const bits = BITS[net?.family ?? 4]
  const field = 'rounded-lg border border-border bg-surface px-3 py-2 font-mono text-sm text-text'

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
        placeholder="192.168.1.10/24 or 2001:db8::1/64"
        spellCheck={false}
        autoCorrect="off"
        autoCapitalize="off"
        autoComplete="off"
        autoFocus
        aria-invalid={result && !result.ok ? true : undefined}
        className={`block w-full rounded-lg border bg-surface px-3 py-2.5 font-mono text-text placeholder:font-display placeholder:text-text-muted ${
          result && !result.ok ? 'border-danger' : 'border-border'
        }`}
      />
      <p role="alert" className="mt-1.5 mb-0 min-h-5 text-sm text-danger">
        {result && !result.ok ? result.error : ''}
      </p>

      <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-text-muted">
        <span>Try:</span>
        {EXAMPLES.map((example) => (
          <Button key={example} onClick={() => setInput(example)} className="px-3 py-1 font-mono font-normal">
            {example}
          </Button>
        ))}
      </div>

      <fieldset className="mt-4 mb-0 min-w-0 rounded-lg border border-border p-3">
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
                disabled={!net}
                onChange={(e) => setPrefix(Number(e.target.value))}
                className={`block disabled:opacity-50 ${field}`}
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
                placeholder="e.g. 500"
                className={`w-32 placeholder:font-display placeholder:text-text-muted ${field}`}
              />
              <Button onClick={() => wantedPrefix !== null && setPrefix(wantedPrefix)} disabled={wantedPrefix === null}>
                {wantedPrefix === null ? 'Set prefix' : `Use /${wantedPrefix}`}
              </Button>
            </span>
          </div>
        </div>
        <p className="mt-2 mb-0 min-h-5 text-sm text-text-muted" role="status">
          {!net
          ? 'Enter an address above, such as 192.168.178.1, then set the size here.'
          : wanted.trim() === ''
            ? ''
            : wantedCount === null
              ? 'Enter a whole number.'
              : wantedPrefix === null
                ? `No IPv${net?.family ?? 4} network has room for that many.`
                : `The smallest network with room for ${formatCount(wantedCount)} is a /${wantedPrefix}.`}
        </p>
      </fieldset>

      {net && (
        <>
          <dl className="mt-6 mb-0 overflow-hidden rounded-lg border border-border">
            {shown.map(([label, value]) => (
              <div key={label} className="grid gap-x-4 border-b border-border bg-surface px-3 py-2.5 last:border-b-0 sm:grid-cols-[14rem_1fr]">
                <dt className="text-sm text-text-muted">{label}</dt>
                <dd className={`m-0 break-all ${label === 'Kind of range' ? '' : 'font-mono text-[13px] sm:text-sm'}`}>{value}</dd>
              </div>
            ))}
          </dl>
          {net.note && <p className="mt-3 mb-0 text-sm text-text-muted">{net.note}</p>}
          <div className="mt-4">
            <CopyButton text={asText} label="Copy all" />
          </div>
        </>
      )}

      <Spanning onOpen={setInput} />

      <p className="mt-8 max-w-2xl text-sm text-text-muted">
        The prefix says how many leading bits of the address name the network; the rest number the addresses in it. In
        IPv4 the first address of a network names it and the last is for broadcast, so neither is usable for a device;
        IPv6 has no such rule. Everything is calculated on this page and nothing is sent anywhere.
      </p>
    </>
  )
}

/** The smallest network that contains two addresses. */
function Spanning({ onOpen }: { onOpen: (cidr: string) => void }) {
  const [first, setFirst] = useState('')
  const [second, setSecond] = useState('')
  const result = first.trim() === '' || second.trim() === '' ? null : spanning(first, second)
  const net = result?.ok ? result.value : null
  const box = 'block w-full rounded-lg border border-border bg-surface px-3 py-2.5 font-mono text-text placeholder:font-display placeholder:text-text-muted'
  const input = (id: string, label: string, value: string, change: (value: string) => void, placeholder: string) => (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm text-text-muted">
        {label}
      </label>
      <input
        id={id}
        type="text"
        value={value}
        onChange={(e) => change(e.target.value)}
        placeholder={placeholder}
        spellCheck={false}
        autoCorrect="off"
        autoCapitalize="off"
        autoComplete="off"
        className={box}
      />
    </div>
  )

  return (
    <section className="mt-10">
      <h2 className="mt-0 mb-1 text-xl font-semibold">Smallest network for two addresses</h2>
      <p className="mt-0 mb-4 max-w-2xl text-sm text-text-muted">
        Enter two addresses to find the smallest network that contains both, for a route or a firewall rule that has to
        cover them.
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        {input('span-first', 'First address', first, setFirst, '192.168.1.10')}
        {input('span-second', 'Second address', second, setSecond, '192.168.2.10')}
      </div>
      <p role="alert" className="mt-1.5 mb-0 min-h-5 text-sm text-danger">
        {result && !result.ok ? result.error : ''}
      </p>

      {net && (
        <>
          <dl className="mt-2 mb-0 overflow-hidden rounded-lg border border-border">
            {(
              [
                ['Network', net.cidr],
                ['Netmask', net.netmask],
                ['Network address', net.network],
                [net.family === 4 ? 'Broadcast address' : 'Last address', net.last],
                ['Addresses in total', formatCount(net.total)],
              ] as [string, string | undefined][]
            )
              .filter(([, value]) => value !== undefined)
              .map(([label, value]) => (
                <div key={label} className="grid gap-x-4 border-b border-border bg-surface px-3 py-2.5 last:border-b-0 sm:grid-cols-[14rem_1fr]">
                  <dt className="text-sm text-text-muted">{label}</dt>
                  <dd className="m-0 font-mono text-[13px] break-all sm:text-sm">{value}</dd>
                </div>
              ))}
          </dl>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button
              onClick={() => {
                onOpen(net.cidr)
                window.scrollTo({ top: 0 })
              }}
            >
              Show all details above
            </Button>
            <CopyButton text={net.cidr} label="Copy network" />
          </div>
        </>
      )}
    </section>
  )
}
