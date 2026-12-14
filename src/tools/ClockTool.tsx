import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Actions } from '../components/Actions'
import { Button } from '../components/Button'
import { Checkbox } from '../components/Checkbox'
import { Choice } from '../components/Choice'
import { CopyButton } from '../components/CopyButton'
import { Explanation } from '../components/Explanation'
import { TextField } from '../components/Field'
import { StatusLine } from '../components/StatusLine'
import { ZoneSelect } from '../components/ZoneSelect'
import {
  beepNumber,
  clockIn,
  clockParts,
  countdownText,
  dateLine,
  defaultSettings,
  deviceHours,
  formatSettings,
  lapRows,
  lapsText,
  MODE_NAMES,
  MODES,
  parseDuration,
  parseSettings,
  stopwatchText,
  titleText,
  zoneDifference,
  zoneName,
  type Hours,
  type Mode,
  type Settings,
} from '../lib/clock'
import { SITE_NAME } from '../lib/routes'
import { onTick } from '../lib/ticker'
import { fieldsIn, localZone, zoneChoices } from '../lib/time'

const MODE_OPTIONS = MODES.map((mode) => ({ value: mode, label: MODE_NAMES[mode] }))

const HOURS_OPTIONS: { value: '12' | '24'; label: string }[] = [
  { value: '24', label: '24 hours' },
  { value: '12', label: '12 hours' },
]

/** Durations offered under the field, as they are written into it. */
const QUICK: { text: string; label: string }[] = [
  { text: '1:00', label: '1 minute' },
  { text: '5:00', label: '5 minutes' },
  { text: '10:00', label: '10 minutes' },
  { text: '25:00', label: '25 minutes' },
]

/** The one sentence shown after each part. */
const LEADS: Record<Mode, string> = {
  clock: 'The time is your device’s own, and the tab’s title shows it while you work in another tab.',
  stopwatch: 'The stopwatch goes on while you look at the clock or the timer, or at another tab.',
  timer: 'The timer goes on in another tab and tells you at its end, with a sound and, if you allow it, a notification.',
}

/** A stopwatch: when it was last started, and what it had counted before. */
interface Stopwatch {
  startedAt: number | null
  banked: number
  /** What the stopwatch showed at each lap. */
  laps: number[]
}

/** A timer: when it ends while it runs; what is left while it is paused,
 * null before its first start; and whether its time is up. */
interface Timer {
  endsAt: number | null
  left: number | null
  done: boolean
}

const NO_STOPWATCH: Stopwatch = { startedAt: null, banked: 0, laps: [] }
const NO_TIMER: Timer = { endsAt: null, left: null, done: false }

const elapsed = (watch: Stopwatch, now: number) => watch.banked + (watch.startedAt === null ? 0 : Math.max(0, now - watch.startedAt))

/** The moment, kept up to date: once a second, and more often while a
 * time with finer steps is shown. */
function useNow(everyMs = 0): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => onTick(() => setNow(Date.now())), [])
  useEffect(() => {
    if (!everyMs) return
    const timer = setInterval(() => setNow(Date.now()), everyMs)
    return () => clearInterval(timer)
  }, [everyMs])
  return now
}

/** Fills the screen with one element and keeps the screen awake meanwhile,
 * where the browser can do either. */
function useFullScreen() {
  const ref = useRef<HTMLDivElement>(null)
  const [full, setFull] = useState(false)

  useEffect(() => {
    const onChange = () => setFull(document.fullscreenElement !== null && document.fullscreenElement === ref.current)
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  useEffect(() => {
    if (!full || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let over = false
    const keepAwake = () => {
      navigator.wakeLock
        .request('screen')
        .then((got) => {
          if (over) void got.release()
          else lock = got
        })
        .catch(() => {})
    }
    // The browser lets go of the screen when the tab is hidden.
    const onVisible = () => document.visibilityState === 'visible' && keepAwake()
    keepAwake()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      over = true
      document.removeEventListener('visibilitychange', onVisible)
      void lock?.release().catch(() => {})
    }
  }, [full])

  function toggle() {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    else void ref.current?.requestFullscreen().catch(() => {})
  }

  return { ref, full, toggle, supported: document.fullscreenEnabled === true }
}

/** Three short tones. Made by the browser, so no sound file is loaded.
 * Answers with the tones, so that they can be cut short. */
function beep(audio: AudioContext): OscillatorNode[] {
  const tones: OscillatorNode[] = []
  void audio.resume().catch(() => {})
  const first = audio.currentTime + 0.05
  for (let i = 0; i < 3; i++) {
    const at = first + i * 0.4
    const tone = audio.createOscillator()
    const volume = audio.createGain()
    tone.frequency.value = 880
    volume.gain.setValueAtTime(0, at)
    volume.gain.linearRampToValueAtTime(0.25, at + 0.02)
    volume.gain.setValueAtTime(0.25, at + 0.2)
    volume.gain.linearRampToValueAtTime(0, at + 0.25)
    tone.connect(volume).connect(audio.destination)
    tone.start(at)
    tone.stop(at + 0.3)
    tones.push(tone)
  }
  return tones
}

type Permission = NotificationPermission | 'none'

const notificationPermission = (): Permission => ('Notification' in window ? Notification.permission : 'none')

/** A system notification that the time is up. A phone's browser shows one
 * only through the site's service worker, so that is the second try. */
async function notify(body: string) {
  if (notificationPermission() !== 'granted') return
  const options = { body, icon: '/favicon.svg', tag: 'timer' }
  try {
    new Notification('Time is up', options)
  } catch {
    try {
      const registration = await navigator.serviceWorker?.getRegistration()
      await registration?.showNotification('Time is up', options)
    } catch {
      // No notification can be shown here; the page and its title still say it.
    }
  }
}

export function ClockTool() {
  const defaults = useMemo(() => defaultSettings(deviceHours()), [])
  const zones = useMemo(() => zoneChoices(), [])
  const local = useMemo(() => localZone(), [])

  const [settings, setSettings] = useState(() => parseSettings(window.location.hash, defaults))
  const change = (next: Partial<Settings>) => setSettings((now) => ({ ...now, ...next }))

  // The settings stand in the address after the "#", and the address is
  // read again when somebody edits it there.
  useEffect(() => {
    const hash = formatSettings(settings, defaults)
    const wanted = hash ? `#${hash}` : ''
    if (window.location.hash !== wanted) {
      window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search + wanted)
    }
  }, [settings, defaults])
  useEffect(() => {
    const onHash = () => setSettings(parseSettings(window.location.hash, defaults))
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [defaults])

  const { mode, hours } = settings
  const zone = settings.zone || local
  const screen = useFullScreen()

  // ── The stopwatch ──
  const [watch, setWatch] = useState(NO_STOPWATCH)
  const watchRuns = watch.startedAt !== null

  function startStopWatch() {
    const now = Date.now()
    setWatch((w) => (w.startedAt === null ? { ...w, startedAt: now } : { ...w, startedAt: null, banked: elapsed(w, now) }))
  }
  function lap() {
    const now = Date.now()
    setWatch((w) => ({ ...w, laps: [...w.laps, elapsed(w, now)] }))
  }

  // ── The timer ──
  const [timer, setTimer] = useState(NO_TIMER)
  const [permission, setPermission] = useState(notificationPermission)
  const audio = useRef<AudioContext | null>(null)
  /** The pop-up of a timer whose time is up: the duration it names and
   * when the time was up. It stays until it is closed. */
  const [alarm, setAlarm] = useState<{ duration: string; since: number } | null>(null)
  const duration = parseDuration(settings.duration)
  const total = duration.ok ? duration.value : null
  const timerRuns = timer.endsAt !== null
  const timerPaused = !timerRuns && timer.left !== null && !timer.done

  /** Sound may start only from a click, so the click on Start or on the
   * Sound box gets it ready for the end of the timer. */
  function readySound() {
    try {
      audio.current ??= new AudioContext()
      void audio.current.resume().catch(() => {})
    } catch {
      // This browser makes no sound; the timer ends without one.
    }
  }

  function startPauseTimer() {
    const now = Date.now()
    if (timer.endsAt !== null) {
      setTimer({ endsAt: null, left: Math.max(0, timer.endsAt - now), done: false })
    } else if (total !== null) {
      if (settings.sound) readySound()
      setTimer({ endsAt: now + (timerPaused ? timer.left! : total), left: null, done: false })
    }
  }

  function setDuration(text: string) {
    change({ duration: text })
    setTimer(NO_TIMER)
  }

  // What the end of the timer needs to know, as it is at that moment.
  const atEnd = useRef(settings)
  useEffect(() => {
    atEnd.current = settings
  })

  // The end is aimed at with a timeout of its own, and looked for at every
  // tick as well: in a background tab the timeout may be held back.
  useEffect(() => {
    const endsAt = timer.endsAt
    if (endsAt === null) return
    let ended = false
    const end = () => {
      if (ended) return
      ended = true
      setTimer((t) => (t.endsAt === endsAt ? { endsAt: null, left: 0, done: true } : t))
      const { popup, sound, notify: wanted } = atEnd.current
      const length = atEnd.current.duration.trim()
      // With the pop-up, the beeps are its business (below).
      if (popup) setAlarm({ duration: length, since: Date.now() })
      else if (sound && audio.current) beep(audio.current)
      if (wanted) void notify(`Your timer of ${length} has ended.`)
    }
    const off = onTick(() => Date.now() >= endsAt && end())
    const timeout = setTimeout(end, Math.max(0, endsAt - Date.now()))
    return () => {
      off()
      clearTimeout(timeout)
    }
  }, [timer.endsAt])

  // While the pop-up is open the beep comes again and again, until the
  // pop-up is closed, the sound is switched off or five minutes are over.
  // Closing cuts a beep short.
  const alarmSince = alarm?.since
  useEffect(() => {
    if (alarmSince === undefined || !settings.sound) return
    let last = -1
    let tones: OscillatorNode[] = []
    const ring = () => {
      const due = beepNumber(Date.now(), alarmSince)
      if (!audio.current || due === null || due <= last) return
      last = due
      tones = beep(audio.current)
    }
    ring()
    const off = onTick(ring)
    return () => {
      off()
      for (const tone of tones) {
        try {
          tone.stop()
        } catch {
          // It had not started or was over already.
        }
      }
    }
  }, [alarmSince, settings.sound])

  const notifyOn = settings.notify && permission === 'granted'
  async function setNotify(on: boolean) {
    if (!on) return change({ notify: false })
    if (!('Notification' in window)) return setPermission('none')
    let answer: Permission = Notification.permission
    if (answer === 'default') answer = await Notification.requestPermission().catch(() => 'denied' as const)
    setPermission(answer)
    change({ notify: answer === 'granted' })
  }
  const notifyNote =
    permission === 'none'
      ? 'This browser shows no notifications.'
      : permission === 'denied'
        ? 'Your browser blocks notifications from this site. You can allow them in its settings for this site.'
        : settings.notify && permission === 'default'
          ? 'Tick “Notification” so that the browser asks you once.'
          : undefined

  return (
    <>
      {alarm && <TimeIsUp duration={alarm.duration} onClose={() => setAlarm(null)} />}
      <TabTitle settings={settings} zone={zone} watch={watch} timer={timer} total={total} />

      <div className="mb-5">
        <Choice legend="Show" name="clock-mode" options={MODE_OPTIONS} value={mode} onChange={(next) => change({ mode: next })} />
      </div>

      {mode === 'clock' && (
        <div className="mb-4 grid items-end gap-x-4 gap-y-3 sm:grid-cols-2">
          <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
            <Choice
              legend="Hours"
              name="clock-hours"
              options={HOURS_OPTIONS}
              value={String(hours) as '12' | '24'}
              onChange={(next) => change({ hours: Number(next) as Hours })}
            />
            <Checkbox label="Seconds" checked={settings.seconds} onChange={(seconds) => change({ seconds })} className="min-h-9.5" />
          </div>
          <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
            <ZoneSelect label="Time zone" value={zone} onChange={(next) => change({ zone: next === local ? '' : next })} zones={zones} />
            <ZoneSelect label="Also show in" value={settings.also} onChange={(also) => change({ also })} zones={zones} empty="No other time zone" />
          </div>
        </div>
      )}

      {mode === 'timer' && (
        <div className="mb-2">
          <TextField
            mono
            label="Duration"
            value={settings.duration}
            onChange={setDuration}
            placeholder="For example 25, 1:30 or 1:00:00"
            inputMode="numeric"
            width="block w-full sm:w-64"
            disabled={timerRuns || timerPaused}
            error={!duration.ok && settings.duration.trim() !== '' ? duration.error : undefined}
            note={
              timerRuns || timerPaused
                ? 'Reset the timer to set another duration.'
                : settings.duration.trim() === ''
                  ? 'Write a duration to start the timer.'
                  : undefined
            }
          />
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-text-muted">
            <span>Set:</span>
            {QUICK.map((quick) => (
              <Button key={quick.text} onClick={() => setDuration(quick.text)} disabled={timerRuns || timerPaused} className="px-3 py-1 font-normal">
                {quick.label}
              </Button>
            ))}
          </div>
        </div>
      )}

      {/* The display and its buttons are what full screen shows. */}
      <div ref={screen.ref} className={screen.full ? 'flex flex-col items-center justify-center gap-[4vh] bg-bg p-6' : 'mt-4'}>
        <div className={screen.full ? 'w-full text-center' : 'rounded-lg border border-border bg-surface px-3 py-8 text-center sm:py-12'}>
          {mode === 'clock' && <ClockFace zone={zone} also={settings.also} hours={hours} seconds={settings.seconds} full={screen.full} />}
          {mode === 'stopwatch' && <StopwatchFace watch={watch} full={screen.full} />}
          {mode === 'timer' && <TimerFace timer={timer} total={total} hours={hours} zone={local} full={screen.full} />}
        </div>

        <Actions className={screen.full ? 'justify-center' : 'mt-3'}>
          {mode === 'clock' && <CopyNow zone={zone} hours={hours} seconds={settings.seconds} />}
          {mode === 'stopwatch' && (
            <>
              <Button onClick={startStopWatch}>{watchRuns ? 'Stop' : 'Start'}</Button>
              <Button onClick={lap} disabled={!watchRuns}>
                Lap
              </Button>
              <Button onClick={() => setWatch(NO_STOPWATCH)} disabled={!watchRuns && watch.banked === 0}>
                Reset
              </Button>
            </>
          )}
          {mode === 'timer' && (
            <>
              <Button onClick={startPauseTimer} disabled={total === null}>
                {timerRuns ? 'Pause' : timerPaused ? 'Resume' : 'Start'}
              </Button>
              <Button onClick={() => setTimer(NO_TIMER)} disabled={!timerRuns && timer.left === null}>
                Reset
              </Button>
            </>
          )}
          {screen.supported && <Button onClick={screen.toggle}>{screen.full ? 'Leave full screen' : 'Full screen'}</Button>}
        </Actions>
      </div>

      {mode === 'stopwatch' && <Laps laps={watch.laps} />}

      {mode === 'timer' && (
        <div className="mt-5">
          <div className="flex flex-wrap gap-x-6 gap-y-1">
            <Checkbox label="Pop-up" checked={settings.popup} onChange={(popup) => change({ popup })} />
            <Checkbox
              label="Sound"
              checked={settings.sound}
              onChange={(sound) => {
                if (sound) readySound()
                change({ sound })
              }}
            />
            <Checkbox label="Notification" checked={notifyOn} onChange={(on) => void setNotify(on)} />
          </div>
          <StatusLine note={notifyNote} />
        </div>
      )}

      <Explanation lead={LEADS[mode]}>
        <p>
          What you choose here is written into the address after the “#”: the part of an address that your browser
          keeps to itself and never sends to a server. Bookmark the page as you like it, and it opens that way again.
        </p>
        <p>
          The page reads the time from your device, so it is as right as your device’s clock. The rules of the time
          zones come from your browser.
        </p>
        <p>
          A running stopwatch or timer lives in this tab only: reloading or closing the tab ends it. Full screen
          keeps the screen awake where the browser can do that.
        </p>
        <p>
          With “Pop-up”, the end of the timer opens a box over the page that stays until you close it. With “Sound”
          as well, the beep comes again until then, and stops by itself after five minutes. Without the pop-up the
          timer beeps once.
        </p>
        <p>
          The sound is made by your browser; no sound file is loaded. For a notification the browser asks you once
          and remembers your answer itself. You change it in the browser’s settings for this site.
        </p>
      </Explanation>
    </>
  )
}

/** The pop-up at the end of a timer. It lies over the page, and over a
 * full screen too, and goes with “Stop” or the Escape key. */
function TimeIsUp({ duration, onClose }: { duration: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const box = dialog.current
    if (box && !box.open) box.showModal()
  }, [])
  return (
    <dialog
      ref={dialog}
      aria-labelledby="time-is-up"
      onClose={onClose}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-lg border border-border bg-bg p-6 text-center text-text backdrop:bg-bg"
    >
      <h2 id="time-is-up" className="mt-0 mb-2 text-2xl font-semibold">
        Time is up
      </h2>
      <p className="mt-0 mb-5 text-text-muted">
        Your timer of <span className="font-mono text-text">{duration}</span> has ended.
      </p>
      <Button autoFocus onClick={() => dialog.current?.close()}>
        Stop
      </Button>
    </dialog>
  )
}

/** Puts the running time into the tab's title. A timer whose time is up
 * says so whichever part is shown. It draws nothing. */
function TabTitle({ settings, zone, watch, timer, total }: { settings: Settings; zone: string; watch: Stopwatch; timer: Timer; total: number | null }) {
  const now = useNow()
  let title: string
  if (timer.done) {
    title = titleText('Time is up', 'timer')
  } else if (settings.mode === 'clock') {
    title = titleText(clockIn(now, zone, settings), 'clock')
  } else if (settings.mode === 'stopwatch') {
    // Whole seconds: the hundredths would only flicker up there.
    title = titleText(stopwatchText(elapsed(watch, now)).slice(0, -3), 'stopwatch')
  } else {
    title = titleText(countdownText(timer.endsAt !== null ? timer.endsAt - now : (timer.left ?? total ?? 0)), 'timer')
  }
  const text = `${title} · ${SITE_NAME}`
  // On every drawing, not only when the text changes: whatever else sets
  // the title of the page must not stay there. The page's own title is set
  // right after this one when the page opens, hence the second drawing.
  const [, redraw] = useState(0)
  useEffect(() => {
    const soon = setTimeout(() => redraw(1), 0)
    return () => clearTimeout(soon)
  }, [])
  useEffect(() => {
    if (document.title !== text) document.title = text
  })
  return null
}

/** The large value of a display with the line under it. The value changes
 * all the time and is therefore no live region: a screen reader would
 * read every second aloud. */
function Face({ value, period, full, children }: { value: string; period?: string; full: boolean; children?: ReactNode }) {
  return (
    <>
      <div className={`font-mono leading-none text-text tabular-nums ${full ? 'text-[13vw]' : 'text-5xl sm:text-8xl'}`}>
        {value}
        {period && <span className="ml-[0.3em] text-[0.4em]">{period}</span>}
      </div>
      <div className={`text-text-muted ${full ? 'mt-[3vh] text-[2.5vw] max-sm:text-base' : 'mt-4'}`}>{children}</div>
    </>
  )
}

function ClockFace({ zone, also, hours, seconds, full }: { zone: string; also: string; hours: Hours; seconds: boolean; full: boolean }) {
  const now = useNow()
  const { time, period } = clockParts(fieldsIn(now, zone), { hours, seconds })
  return (
    <Face value={time} period={period} full={full}>
      <p className={`m-0 text-text ${full ? '' : 'text-lg'}`}>{dateLine(now, zone)}</p>
      <p className={`m-0 ${full ? '' : 'text-sm'}`}>{zoneName(now, zone)}</p>
      {also && also !== zone && (
        <p className={`mx-auto mt-4 mb-0 w-fit border-t border-border pt-4 ${full ? '' : 'text-sm'}`}>
          <span className="font-mono text-text">{clockIn(now, also, { hours, seconds })}</span>
          <span className="ml-3 font-mono">{also}</span>
          <br />
          {dateLine(now, also)}, {zoneDifference(now, zone, also)}
        </p>
      )}
    </Face>
  )
}

function StopwatchFace({ watch, full }: { watch: Stopwatch; full: boolean }) {
  const now = useNow(watch.startedAt === null ? 0 : 40)
  return (
    <Face value={stopwatchText(elapsed(watch, now))} full={full}>
      <p className="m-0">{watch.startedAt !== null ? 'Running' : watch.banked > 0 ? 'Stopped' : 'Press “Start”.'}</p>
    </Face>
  )
}

/** The line under the timer changes only when the timer starts, pauses or
 * ends, so it can be announced: it is how a screen reader hears the end. */
function TimerFace({ timer, total, hours, zone, full }: { timer: Timer; total: number | null; hours: Hours; zone: string; full: boolean }) {
  const now = useNow(timer.endsAt === null ? 0 : 200)
  const left = timer.endsAt !== null ? timer.endsAt - now : (timer.left ?? total ?? 0)
  return (
    <Face value={countdownText(left)} full={full}>
      <p role="status" className="m-0">
        {timer.done ? (
          <strong className="text-ok">Time is up</strong>
        ) : timer.endsAt !== null ? (
          `Ends at ${clockIn(timer.endsAt, zone, { hours, seconds: true })}`
        ) : timer.left !== null ? (
          'Paused'
        ) : total === null ? (
          'No duration yet'
        ) : (
          'Press “Start”.'
        )}
      </p>
    </Face>
  )
}

/** Copies the date and time shown at the press. The note names what was
 * copied, because the clock has moved on by the time it is read. */
function CopyNow({ zone, hours, seconds }: { zone: string; hours: Hours; seconds: boolean }) {
  const [copied, setCopied] = useState<string | null | false>(null)
  async function copy() {
    const now = Date.now()
    const time = clockIn(now, zone, { hours, seconds })
    try {
      await navigator.clipboard.writeText(`${dateLine(now, zone)}, ${time}`)
      setCopied(time)
    } catch {
      setCopied(false)
    }
  }
  return (
    <span className="inline-flex items-center gap-3">
      <Button onClick={copy}>Copy</Button>
      <span role="status" className={`text-sm empty:hidden ${copied === false ? 'text-danger' : 'text-ok'}`}>
        {copied === false ? 'Could not copy' : copied ? `Copied ${copied}` : ''}
      </span>
    </span>
  )
}

/** The laps, the newest on top, where the eye is while the watch runs. */
function Laps({ laps }: { laps: number[] }) {
  const rows = lapRows(laps).reverse()
  return (
    <div className="mt-5">
      {rows.length === 0 ? (
        <p className="m-0 flex min-h-14 items-center rounded-lg border border-border bg-surface px-3 text-sm text-text-muted sm:px-4">
          Laps appear here.
        </p>
      ) : (
        <table aria-label="Laps" className="w-full border-separate border-spacing-0 overflow-hidden rounded-lg border border-border bg-surface text-left">
          <thead>
            <tr className="text-sm text-text-muted">
              <th className="px-3 py-2 font-normal sm:px-4">Lap</th>
              <th className="px-3 py-2 font-normal sm:px-4">Lap time</th>
              <th className="px-3 py-2 font-normal sm:px-4">Total</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.number} className="font-mono tabular-nums">
                <td className="border-t border-border px-3 py-2 sm:px-4">{row.number}</td>
                <td className="border-t border-border px-3 py-2 sm:px-4">{row.lap}</td>
                <td className="border-t border-border px-3 py-2 sm:px-4">{row.total}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Actions className="mt-3">
        <CopyButton text={lapsText(laps)} label="Copy all" />
      </Actions>
    </div>
  )
}
