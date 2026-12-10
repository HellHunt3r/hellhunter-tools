import { useState } from 'react'
import { Button } from '../components/Button'
import { Choice } from '../components/Choice'
import { CopyButton } from '../components/CopyButton'
import { TextBox } from '../components/TextBox'
import { decodeText, encodeText, FORMATS, type Format } from '../lib/encoding'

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
          actions={<CopyButton text={text} />}
        />
        <TextBox
          label={`Encoded (${current?.label})`}
          value={encoded}
          onChange={fromEncoded}
          error={error?.side === 'encoded' ? error.message : undefined}
          rows={8}
          placeholder="Encoded value"
          actions={<CopyButton text={encoded} />}
        />
      </div>

      <div className="mt-4">
        <Button onClick={() => fromText('')} disabled={text === '' && encoded === ''}>
          Clear
        </Button>
      </div>

      <p className="mt-8 max-w-2xl text-sm text-text-muted">
        Text is read and written as UTF-8, so umlauts, emoji and other scripts come through. Decoding accepts both
        Base64 alphabets, with or without padding. Encoding is not encryption: anyone can decode these values. The
        conversion happens on this page and nothing is sent or stored anywhere.
      </p>
    </>
  )
}
