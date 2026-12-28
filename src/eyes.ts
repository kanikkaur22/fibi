import { useEffect } from 'react'

/** Every eye on screen follows your finger or mouse. Skipped when someone prefers less motion. */
export function useEyesFollow() {
  useEffect(() => {
    const calm = matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    const look = (e: PointerEvent) => {
      if (calm.matches) return
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        document.querySelectorAll<SVGCircleElement>('.pupil').forEach((pupil) => {
          const eye = pupil.previousElementSibling!.getBoundingClientRect()
          const dx = e.clientX - (eye.left + eye.width / 2)
          const dy = e.clientY - (eye.top + eye.height / 2)
          const far = Math.hypot(dx, dy) || 1
          const room = Number(pupil.dataset.room) * Math.min(1, far / 60)
          const x = (dx / far) * room - Number(pupil.dataset.x)
          // Eyes with lids only look side to side, or the pupil would hide under them.
          const y = pupil.dataset.lids ? 0 : (dy / far) * room - Number(pupil.dataset.y)
          pupil.style.transform = `translate(${x}px, ${y}px)`
        })
      })
    }
    window.addEventListener('pointermove', look, { passive: true })
    window.addEventListener('pointerdown', look, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', look)
      window.removeEventListener('pointerdown', look)
    }
  }, [])
}
