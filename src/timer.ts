import { useEffect, useRef, useState } from 'react'

export const GUESS_SECONDS = 12

// Time left per round. It outlives the screen, so switching tabs pauses the clock instead of refilling it.
const left = new Map<string, number>()
export const resetTimers = () => left.clear()

/** Counts down while `running`, then calls onEnd once. Returns seconds left. */
export function useCountdown(round: string, running: boolean, onEnd: () => void) {
  const [ms, setMs] = useState(() => left.get(round) ?? GUESS_SECONDS * 1000)
  const end = useRef(onEnd)
  end.current = onEnd
  useEffect(() => {
    if (!running) return
    let last = performance.now()
    const tick = setInterval(() => {
      const now = performance.now()
      // Capped, so time spent outside the app doesn't count.
      const next = Math.max(0, (left.get(round) ?? GUESS_SECONDS * 1000) - Math.min(now - last, 1000))
      last = now
      left.set(round, next)
      setMs(next)
      if (!next) { clearInterval(tick); end.current() }
    }, 100)
    return () => clearInterval(tick)
  }, [round, running])
  return ms / 1000
}
