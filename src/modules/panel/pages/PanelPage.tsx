import { ArrowLeft, ArrowRight, RefreshCw } from 'lucide-react'
import { ThemeToggle } from '@/components/theme-toggle'
import { cn } from '@/lib/utils'
import { PanelTabs } from '@/modules/panel/components'
import { usePanelBoard } from '@/modules/panel/hooks'
import { PanelBoardProvider } from '@/modules/panel/store/PanelBoardProvider'

/** Page shell for the panel status board. */
export function PanelPage() {
  return (
    <PanelBoardProvider>
      <PanelBoardContent />
    </PanelBoardProvider>
  )
}

function PanelBoardContent() {
  const { isInitialLoading, isRefreshing, refresh } = usePanelBoard()

  return (
    <main className="relative mx-auto min-h-dvh w-full max-w-xl px-4 pb-16 pt-8 sm:px-6 sm:pt-12">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-80 bg-[radial-gradient(60%_100%_at_50%_0%,hsl(var(--primary)/0.06),transparent_70%)]"
      />

      <header className="mb-6 flex animate-fade-down items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-[28px] sm:leading-9">
            Panel Review
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Swipe a card or use its buttons to move it to another list.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={isRefreshing || isInitialLoading}
            aria-label="Refresh panel lists"
            title="Refresh panel lists"
            className="inline-flex size-9 items-center justify-center rounded-xl border border-border/70 bg-card/80 text-muted-foreground shadow-sm backdrop-blur transition-[color,background-color,border-color,translate,scale] duration-200 hover:-translate-y-px hover:border-border hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 active:scale-95 disabled:pointer-events-none disabled:opacity-50"
          >
            <RefreshCw
              className={cn('size-4', isRefreshing && 'animate-spin')}
              aria-hidden="true"
            />
          </button>
          <ThemeToggle />
        </div>
      </header>

      <PanelTabs />

      <p className="mt-8 flex animate-fade-in flex-wrap items-center justify-center gap-1.5 text-center text-xs text-muted-foreground">
        <span>Tip: focus a card and press</span>
        <kbd
          aria-label="Left arrow"
          className="inline-flex h-5 items-center justify-center rounded-md border border-border bg-card px-1.5 text-foreground shadow-sm"
        >
          <ArrowLeft className="size-3" aria-hidden="true" />
        </kbd>
        <kbd
          aria-label="Right arrow"
          className="inline-flex h-5 items-center justify-center rounded-md border border-border bg-card px-1.5 text-foreground shadow-sm"
        >
          <ArrowRight className="size-3" aria-hidden="true" />
        </kbd>
        <span>to move it.</span>
      </p>
    </main>
  )
}
