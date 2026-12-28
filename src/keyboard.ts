import { useEffect } from 'react'

/**
 * The iPhone keyboard slides over the page instead of shrinking it, which would cover the chat box.
 * This measures the keyboard so the CSS can lift the chat box above it (--keyboard) and hide the tab bar.
 */
export function useKeyboard() {
  useEffect(() => {
    const view = window.visualViewport
    if (!view) return
    const measure = () => {
      const zoomed = view.scale > 1.01
      const height = zoomed ? 0 : Math.max(0, Math.round(window.innerHeight - view.height - view.offsetTop))
      const open = height > 120 // smaller changes are just Safari's address bar moving
      document.documentElement.style.setProperty('--keyboard', `${open ? height : 0}px`)
      document.documentElement.toggleAttribute('data-keyboard', open)
    }
    view.addEventListener('resize', measure)
    view.addEventListener('scroll', measure)
    return () => { view.removeEventListener('resize', measure); view.removeEventListener('scroll', measure) }
  }, [])
}
