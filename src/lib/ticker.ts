/** One tick a second for everything on a page that shows a running time.
 * The ticks come from a worker (ticker.worker.ts), which a browser does
 * not slow down while the tab is in the background; where a worker cannot
 * be started, a timer of the page stands in. The worker runs only while
 * somebody listens.
 *
 * A tick says that time has passed, not how much: whoever listens reads
 * the clock itself, so a late or lost tick never makes a time wrong. */

type Listener = () => void

const listeners = new Set<Listener>()
let stop: (() => void) | null = null

function start(): () => void {
  const tick = () => listeners.forEach((listener) => listener())
  let timer: ReturnType<typeof setInterval> | undefined
  let worker: Worker | undefined
  const fallBack = () => {
    worker?.terminate()
    worker = undefined
    timer ??= setInterval(tick, 1000)
  }
  try {
    worker = new Worker(new URL('./ticker.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = tick
    worker.onerror = fallBack
  } catch {
    fallBack()
  }
  return () => {
    worker?.terminate()
    clearInterval(timer)
  }
}

/** Calls `listener` once a second until the function it returns is called. */
export function onTick(listener: Listener): () => void {
  listeners.add(listener)
  stop ??= start()
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) {
      stop?.()
      stop = null
    }
  }
}
