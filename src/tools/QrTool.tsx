import { useMemo, useState } from 'react'
import { Actions } from '../components/Actions'
import { Button } from '../components/Button'
import { Checkbox } from '../components/Checkbox'
import { Choice } from '../components/Choice'
import { Explanation } from '../components/Explanation'
import { TextField } from '../components/Field'
import { StatusLine } from '../components/StatusLine'
import { TextBox } from '../components/TextBox'
import { saveBlob } from '../lib/download'
import { encode, pathData, QUIET_ZONE, TooLongError, toSvg, wifiText, type Level, type QrCode, type WifiSecurity } from '../lib/qr'

type Content = 'text' | 'wifi'

const LEVEL_OPTIONS: { value: Level; label: string }[] = [
  { value: 'L', label: 'Low' },
  { value: 'M', label: 'Medium' },
  { value: 'Q', label: 'High' },
  { value: 'H', label: 'Highest' },
]

const SECURITY: { value: WifiSecurity; label: string }[] = [
  { value: 'WPA', label: 'WPA' },
  { value: 'WEP', label: 'WEP' },
  { value: 'nopass', label: 'None' },
]

/** The side of the saved PNG, about: a module is a whole number of pixels,
 * so the edges stay sharp. */
const PNG_SIDE = 1024

function savePng(code: QrCode) {
  const side = code.size + QUIET_ZONE * 2
  const scale = Math.max(4, Math.floor(PNG_SIDE / side))
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = side * scale
  const context = canvas.getContext('2d')
  if (!context) return
  context.fillStyle = '#fff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.fillStyle = '#000'
  code.modules.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (dark) context.fillRect((x + QUIET_ZONE) * scale, (y + QUIET_ZONE) * scale, scale, scale)
    }),
  )
  canvas.toBlob((blob) => {
    if (blob) saveBlob(blob, 'qr-code.png')
  }, 'image/png')
}

export function QrTool() {
  const [content, setContent] = useState<Content>('text')
  const [level, setLevel] = useState<Level>('M')
  const [text, setText] = useState('')
  const [ssid, setSsid] = useState('')
  const [password, setPassword] = useState('')
  const [security, setSecurity] = useState<WifiSecurity>('WPA')
  const [hidden, setHidden] = useState(false)

  // A network without a name is no network: nothing is drawn until it has
  // one.
  const source = content === 'text' ? text : ssid === '' ? '' : wifiText({ ssid, password, security, hidden })

  const { code, error } = useMemo((): { code: QrCode | null; error?: string } => {
    if (source === '') return { code: null }
    try {
      return { code: encode(source, level) }
    } catch (problem) {
      if (!(problem instanceof TooLongError)) throw problem
      return { code: null, error: 'Too long for a QR code at this error correction. Shorten it, or choose a lower one.' }
    }
  }, [source, level])

  const side = code ? code.size + QUIET_ZONE * 2 : 0

  return (
    <>
      <div className="flex flex-wrap items-end gap-4">
        <Choice
          legend="Content"
          name="content"
          options={[
            { value: 'text', label: 'Text or link' },
            { value: 'wifi', label: 'Wi-Fi' },
          ]}
          value={content}
          onChange={setContent}
        />
        <Choice legend="Error correction" name="level" options={LEVEL_OPTIONS} value={level} onChange={setLevel} />
      </div>

      <div className="mt-4">
        {content === 'text' ? (
          <TextBox label="Text or link" value={text} onChange={setText} rows={4} placeholder="Type or paste a text or a link" />
        ) : (
          <div className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
            <TextField label="Network name (SSID)" value={ssid} onChange={setSsid} mono />
            <TextField
              label="Password"
              value={password}
              onChange={setPassword}
              mono
              disabled={security === 'nopass'}
              note={security === 'nopass' ? 'An open network has no password.' : undefined}
            />
            <Choice legend="Security" name="security" options={SECURITY} value={security} onChange={setSecurity} />
            <Checkbox label="Hidden network" checked={hidden} onChange={setHidden} className="self-end py-2" />
          </div>
        )}
      </div>

      <div className="mx-auto mt-6 flex size-64 items-center justify-center overflow-hidden rounded-lg border border-border bg-surface sm:size-80">
        {code && (
          <svg viewBox={`0 0 ${side} ${side}`} role="img" aria-label="The QR code" shapeRendering="crispEdges" className="block size-full">
            <rect width={side} height={side} fill="#fff" />
            <path d={pathData(code.modules)} fill="#000" />
          </svg>
        )}
      </div>
      <StatusLine
        className="mt-1.5 text-center"
        error={error}
        note={
          code
            ? `${code.size} × ${code.size} modules, version ${code.version}.`
            : content === 'text'
              ? 'The QR code appears here as you type.'
              : 'The QR code appears here once the network has a name.'
        }
      />
      <Actions className="mt-2 justify-center">
        <Button
          onClick={() => code && saveBlob(new Blob([toSvg(code.modules)], { type: 'image/svg+xml' }), 'qr-code.svg')}
          disabled={!code}
        >
          Save as SVG
        </Button>
        <Button onClick={() => code && savePng(code)} disabled={!code}>
          Save as PNG
        </Button>
      </Actions>

      <Explanation lead="The code is worked out and drawn in your browser. What you type, a Wi-Fi password included, is sent nowhere.">
        <p>
          A QR code holds its text twice over: once as data and once as error correction, which lets a reader restore
          parts that are dirty, torn or covered: about 7 % of the code at Low, 15 % at Medium, 25 % at High and 30 % at
          Highest. A higher error correction restores more, and makes the code larger and
          finer for the same text. Medium suits a screen and a clean print; choose a higher one for a sticker that will
          wear, or to put a small logo over the middle.
        </p>
        <p>
          The shorter the text, the coarser the code and the easier it is to read from a distance. Text of digits only,
          or of capital letters and digits only, takes less room.
        </p>
        <p>
          A Wi-Fi code holds the network’s name and its password as plain text: whoever can scan it can read the
          password. “WPA” is the choice for WPA2 and WPA3 networks with a password.
        </p>
        <p>
          SVG stays sharp at every size and is the one for print. PNG is a picture of about 1000 pixels a side. Both
          keep the white border, which a reader needs around the code.
        </p>
      </Explanation>
    </>
  )
}
