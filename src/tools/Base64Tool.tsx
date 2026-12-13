import { useState } from 'react'
import { Button } from '../components/Button'
import { Choice } from '../components/Choice'
import { CopyButton } from '../components/CopyButton'
import { Explanation } from '../components/Explanation'
import { TextBox } from '../components/TextBox'
import { decodeText, encodeText, FORMATS, type Format } from '../lib/encoding'

/** With letters outside ASCII, so that the UTF-8 bytes show in the result. */
const EXAMPLE = 'A café in Zürich: two coffees, 9 €'

type Side = 'text' | 'encoded'

export function Base64Tool() {
  const [format, setFormat] = useState<Format>('base64')
  const [text, setText] = useState('')
  const [encoded, setEncoded] = useState('')
  const [error, setError] = useState<{ side: Side; message: string } | null>(null)

  // Each box is filled from the other one. When what was typed cannot be
  // converted, the other box is emptied: an old result next to an error
  // would look like the answer.
  function fromText(nextText: string, nextFormat: Format = format) {
    setText(nextText)
    const result = encodeText(nextFormat, nextText)
    setEncoded(result.ok ? result.value : '')
    setError(result.ok ? null : { side: 'text', message: result.error })
  }

  function fromEncoded(nextEncoded: string) {
    setEncoded(nextEncoded)
    const result = decodeText(format, nextEncoded)
    setText(result.ok ? result.value : '')
    setError(result.ok ? null : { side: 'encoded', message: result.error })
  }

  function changeFormat(next: Format) {
    setFormat(next)
    // The text is what stays; with a broken encoded value there is no text,
    // so that value is read again in the new format.
    if (error?.side === 'encoded') {
      const result = decodeText(next, encoded)
      setText(result.ok ? result.value : '')
      setError(result.ok ? null : { side: 'encoded', message: result.error })
    } else {
      fromText(text, next)
    }
  }

  const current = FORMATS.find((f) => f.format === format)

  return (
    <>
      <Choice
        legend="Format"
        name="format"
        options={FORMATS.map((f) => ({ value: f.format, label: f.label }))}
        value={format}
        onChange={changeFormat}
      />
      <p className="mt-3 mb-5 text-sm text-text-muted">{current?.note} Type in either box; the other one follows.</p>

      <div className="grid gap-4 md:grid-cols-2">
        <TextBox
          label="Text"
          value={text}
          onChange={(value) => fromText(value)}
          error={error?.side === 'text' ? error.message : undefined}
          rows={8}
          placeholder="Plain text"
          note={text === '' ? 'Nothing to copy yet.' : undefined}
          actions={
            <>
              <Button onClick={() => fromText(EXAMPLE)}>Show an example</Button>
              <Button onClick={() => fromText('')} disabled={text === '' && encoded === ''}>
                Clear
              </Button>
              <CopyButton text={text} />
            </>
          }
        />
        <TextBox
          label={`Encoded (${current?.label})`}
          value={encoded}
          onChange={fromEncoded}
          error={error?.side === 'encoded' ? error.message : undefined}
          rows={8}
          placeholder="Encoded value"
          note={encoded === '' ? 'Nothing to copy yet.' : undefined}
          actions={<CopyButton text={encoded} />}
        />
      </div>

      <Explanation lead="Encoding is not encryption: anyone can decode these values.">
        <p>
          Text is read and written as UTF-8, so umlauts, emoji and other scripts come through. Decoding accepts both
          Base64 alphabets, with or without padding.
        </p>
      </Explanation>
    </>
  )
}
