import { flushSync } from 'react-dom'

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

function supportsViewTransitions(): boolean {
  return (
    typeof document !== 'undefined' &&
    typeof document.startViewTransition === 'function'
  )
}

/**
 * Runs a DOM update inside the View Transitions API when the browser
 * supports it, and simply runs it otherwise.
 *
 * @param update synchronous DOM/React update (flushSync is applied).
 * @param kind pass "theme" to play the circular reveal from the toggle.
 */
export function runViewTransition(update: () => void, kind?: 'theme'): void {
  if (!supportsViewTransitions() || prefersReducedMotion()) {
    update()
    return
  }

  const root = document.documentElement
  if (kind === 'theme') root.classList.add('theme-transition')

  const transition = document.startViewTransition(() => {
    flushSync(update)
  })
  void transition.finished.finally(() => {
    if (kind === 'theme') root.classList.remove('theme-transition')
  })
}
