import { useEffect, useState } from 'react'
import { Button } from '../components/Button'
import { Checkbox } from '../components/Checkbox'
import { Choice } from '../components/Choice'
import { CopyButton } from '../components/CopyButton'
import { NumberField } from '../components/NumberField'
import {
  generatePassphrase,
  generatePassword,
  MAX_LENGTH,
  MAX_WORDS,
  MIN_LENGTH,
  MIN_WORDS,
  parseWordList,
  passphraseBits,
  passwordBits,
  strength,
  STRONG_FROM,
  WEAK_BELOW,
  type PassphraseOptions,
  type PasswordOptions,
  type Separator,
  type SetName,
  type Strength,
} from '../lib/password'

type Kind = 'password' | 'passphrase'

const SETS: { name: SetName; label: string }[] = [
  { name: 'lower', label: 'Lower case (a–z)' },
  { name: 'upper', label: 'Upper case (A–Z)' },
  { name: 'digits', label: 'Digits (0–9)' },
  { name: 'symbols', label: 'Symbols (!#$%…)' },
]

const SEPARATOR_LABELS: { value: Separator; label: string }[] = [
  { value: 'hyphen', label: 'Hyphen' },
  { value: 'space', label: 'Space' },
  { value: 'dot', label: 'Dot' },
  { value: 'none', label: 'None' },
]

const STRENGTH: Record<Strength, { label: string; note: string; colour: string }> = {
  weak: { label: 'Weak', note: 'Only for a place that limits the number of guesses.', colour: 'text-danger' },
  fair: {
    label: 'Fair',
    note: 'Enough for an online account, where guesses are limited. Make it longer for anything that matters.',
    colour: 'text-notice',
  },
  strong: { label: 'Strong', note: 'Holds even when an attacker can guess as fast as their hardware allows.', colour: 'text-ok' },
}

const START_PASSWORD: PasswordOptions = { length: 20, sets: ['lower', 'upper', 'digits', 'symbols'], noLookalikes: false }
const START_PHRASE: PassphraseOptions = { words: 7, separator: 'hyphen', capitals: false, digit: false }

export function PasswordTool() {
  const [kind, setKind] = useState<Kind>('password')
  const [password, setPassword] = useState(START_PASSWORD)
  const [phrase, setPhrase] = useState(START_PHRASE)
  const [value, setValue] = useState(() => generatePassword(START_PASSWORD))
  // The word list is a file of its own, fetched with the page's scripts
  // the first time a passphrase is asked for.
  const [words, setWords] = useState<string[] | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)

  const wantsWords = kind === 'passphrase' && !words
  useEffect(() => {
    if (!wantsWords) return
    let current = true
    import('../lib/eff-large-wordlist.txt?raw')
      .then((file) => {
        if (!current) return
        const list = parseWordList(file.default)
        setWords(list)
        setValue(generatePassphrase(list, phrase))
      })
      .catch(() => current && setLoadFailed(true))
    return () => {
      current = false
    }
    // The options at the time the list arrives are the ones to use; a
    // change of them alone must not fetch again.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [wantsWords])

  function make(nextKind: Kind, nextPassword: PasswordOptions, nextPhrase: PassphraseOptions) {
    if (nextKind === 'password') setValue(generatePassword(nextPassword))
    else setValue(words ? generatePassphrase(words, nextPhrase) : '')
  }

  function changePassword(change: Partial<PasswordOptions>) {
    const next = { ...password, ...change }
    setPassword(next)
    make(kind, next, phrase)
  }

  function changePhrase(change: Partial<PassphraseOptions>) {
    const next = { ...phrase, ...change }
    setPhrase(next)
    make(kind, password, next)
  }

  const bits = kind === 'password' ? passwordBits(password) : words ? passphraseBits(words.length, phrase) : 0
  const rating = STRENGTH[strength(bits)]
  const noSet = kind === 'password' && password.sets.length === 0

  return (
    <>
      <Choice
        legend="Kind"
        name="kind"
        options={[
          { value: 'password', label: 'Password' },
          { value: 'passphrase', label: 'Passphrase' },
        ]}
        value={kind}
        onChange={(next) => {
          setKind(next)
          make(next, password, phrase)
        }}
      />

      {kind === 'password' ? (
        <div className="mt-4 flex flex-wrap items-start gap-x-8 gap-y-4">
          <NumberField
            label={`Length (${MIN_LENGTH} to ${MAX_LENGTH})`}
            min={MIN_LENGTH}
            max={MAX_LENGTH}
            value={password.length}
            onChange={(length) => changePassword({ length })}
          />
          <fieldset className="m-0 min-w-0 border-0 p-0">
            <legend className="mb-1.5 p-0 text-sm text-text-muted">Characters</legend>
            <div className="grid gap-2 sm:grid-cols-2 sm:gap-x-6">
              {SETS.map((set) => (
                <Checkbox
                  key={set.name}
                  label={set.label}
                  checked={password.sets.includes(set.name)}
                  onChange={(on) =>
                    changePassword({
                      sets: on ? [...password.sets, set.name] : password.sets.filter((name) => name !== set.name),
                    })
                  }
                />
              ))}
              <Checkbox
                label="Leave out lookalikes (I l 1 O 0 o)"
                checked={password.noLookalikes}
                onChange={(noLookalikes) => changePassword({ noLookalikes })}
              />
            </div>
          </fieldset>
        </div>
      ) : (
        <div className="mt-4 flex flex-wrap items-end gap-x-8 gap-y-4">
          <NumberField
            label={`Words (${MIN_WORDS} to ${MAX_WORDS})`}
            min={MIN_WORDS}
            max={MAX_WORDS}
            value={phrase.words}
            onChange={(count) => changePhrase({ words: count })}
          />
          <Choice
            legend="Between the words"
            name="separator"
            options={SEPARATOR_LABELS}
            value={phrase.separator}
            onChange={(separator) => changePhrase({ separator })}
          />
          <div className="grid gap-2 pb-1">
            <Checkbox label="Capital first letters" checked={phrase.capitals} onChange={(capitals) => changePhrase({ capitals })} />
            <Checkbox label="A digit at the end" checked={phrase.digit} onChange={(digit) => changePhrase({ digit })} />
          </div>
        </div>
      )}

      <output
        aria-label={kind === 'password' ? 'Generated password' : 'Generated passphrase'}
        className="mt-6 block min-h-14 rounded-lg border border-border bg-surface p-3 font-mono text-base break-all whitespace-pre-wrap text-text sm:p-4 sm:text-lg"
      >
        {value}
      </output>

      {/* Always there, so the line does not move the page when it changes. */}
      <p role="status" className="mt-2 mb-0 min-h-5 text-sm text-text-muted">
        {noSet ? (
          <span className="text-danger">Choose at least one kind of character.</span>
        ) : loadFailed && wantsWords ? (
          <span className="text-danger">The word list could not be loaded. Reload the page to try again.</span>
        ) : wantsWords ? (
          'Loading the word list…'
        ) : (
          <>
            <span className={`font-semibold ${rating.colour}`}>{rating.label}</span>
            {`: ${Math.floor(bits)} bits. ${rating.note}`}
          </>
        )}
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button variant="primary" onClick={() => make(kind, password, phrase)} disabled={value === ''}>
          Generate new
        </Button>
        <CopyButton text={value} />
      </div>

      <div className="mt-8 max-w-2xl space-y-3 text-sm text-text-muted">
        <p>
          The value is made on this page from your browser’s secure random number generator (
          <code>crypto.getRandomValues</code>) and never leaves your browser: it is not sent, stored or logged. It is
          gone when you close or reload the page, so copy it into your password manager first.
        </p>
        <p>
          Every character and every word is equally likely. A random number that does not fit the choice evenly is
          thrown away and drawn again, instead of being squeezed in, which would favour some results.
        </p>
        <p>
          The bits say how many guesses an attacker needs who knows exactly how the value was made: each bit doubles
          the number. A password has at least one character of every kind you ticked, and the count takes that into
          account. A passphrase is easier to type and to remember; six words are about as strong as twelve random
          characters.
        </p>
        <p>
          The rating is strict on purpose. Below {WEAK_BELOW} bits is weak, and only from {STRONG_FROM} bits on is a
          value called strong: that is 15 characters of all four kinds, or seven words. Twelve characters are fair, not
          strong.
        </p>
        <p>
          The words come from the EFF Long Wordlist of the Electronic Frontier Foundation (7776 words, made for
          passphrases; Creative Commons Attribution 3.0 US).
        </p>
      </div>
    </>
  )
}
