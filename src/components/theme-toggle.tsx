import { useRef } from 'react'
import { Moon, Sun } from 'lucide-react'
import { useTheme } from 'next-themes'
import { cn } from '@/lib/utils'
import { runViewTransition } from '@/lib/motion'

/**
 * Light/dark toggle. The new theme is revealed with a circular clip from
 * the button (View Transitions API) and falls back to an instant switch.
 * Icon states are driven by the `.dark` class, so no mount guard is needed.
 */
export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme()
  const buttonRef = useRef<HTMLButtonElement>(null)

  const isDark = resolvedTheme === 'dark'
  const label =
    resolvedTheme === undefined
      ? 'Toggle theme'
      : isDark
        ? 'Switch to light theme'
        : 'Switch to dark theme'

  const handleToggle = () => {
    const button = buttonRef.current
    const root = document.documentElement
    if (button) {
      const rect = button.getBoundingClientRect()
      const x = rect.left + rect.width / 2
      const y = rect.top + rect.height / 2
      const radius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y),
      )
      root.style.setProperty('--theme-x', `${x}px`)
      root.style.setProperty('--theme-y', `${y}px`)
      root.style.setProperty('--theme-r', `${radius}px`)
    }
    runViewTransition(() => setTheme(isDark ? 'light' : 'dark'), 'theme')
  }

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={handleToggle}
      aria-label={label}
      title={label}
      className="group relative inline-flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border/70 bg-card/80 text-muted-foreground shadow-sm backdrop-blur transition-[color,background-color,border-color,translate,scale] duration-200 hover:-translate-y-px hover:border-border hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 active:scale-95"
    >
      <Sun
        aria-hidden="true"
        className={cn(
          'absolute size-[18px] rotate-0 scale-100 opacity-100 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:rotate-12',
          'dark:rotate-90 dark:scale-0 dark:opacity-0',
        )}
      />
      <Moon
        aria-hidden="true"
        className={cn(
          'absolute size-[18px] -rotate-90 scale-0 opacity-0 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-rotate-12',
          'dark:rotate-0 dark:scale-100 dark:opacity-100',
        )}
      />
    </button>
  )
}
