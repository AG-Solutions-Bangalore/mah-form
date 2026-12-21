import { useCallback, useState } from 'react'
import { Plus, RefreshCw } from 'lucide-react'
import { ThemeToggle } from '@/components/theme-toggle'
import { cn } from '@/lib/utils'
import { PanelDashboard, PanelTabs } from '@/modules/panel/components'
import { usePanelBoard } from '@/modules/panel/hooks'
import { PanelBoardProvider } from '@/modules/panel/store/PanelBoardProvider'
import type { PanelItem } from '@/modules/panel/types'
import { PanelEditPage } from './PanelEditPage'

/** Page shell for the panel status board. */
export function PanelPage() {
  return (
    <PanelBoardProvider>
      <PanelBoardContent />
    </PanelBoardProvider>
  )
}

type PanelView =
  | { kind: 'board' }
  | { kind: 'edit'; item: PanelItem }
  | { kind: 'create' }

function PanelBoardContent() {
  const { isInitialLoading, isRefreshing, refresh } = usePanelBoard()
  const [view, setView] = useState<PanelView>({ kind: 'board' })

  const handleEditCard = useCallback((item: PanelItem) => {
    setView({ kind: 'edit', item })
  }, [])
  const handleCreate = useCallback(() => {
    setView({ kind: 'create' })
  }, [])
  const handleBack = useCallback(() => {
    setView({ kind: 'board' })
  }, [])

  if (view.kind === 'edit') {
    return <PanelEditPage item={view.item} onBack={handleBack} />
  }
  if (view.kind === 'create') {
    return <PanelEditPage onBack={handleBack} />
  }

  return (
    <main className="relative mx-auto min-h-dvh w-full max-w-xl px-4 pb-16 pt-4 sm:px-6 sm:pt-6">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-80 bg-[radial-gradient(60%_100%_at_50%_0%,hsl(var(--primary)/0.06),transparent_70%)]"
      />

      <header className="mb-4 flex animate-fade-down items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="mt-1 text-sm text-muted-foreground">
            Swipe a card to move it to another list.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={handleCreate}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border/70 bg-card/80 px-2.5 text-xs font-medium text-foreground shadow-sm backdrop-blur transition-[color,background-color,border-color,translate,scale] duration-200 hover:-translate-y-px hover:border-border hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 active:scale-95 sm:px-3"
          >
            <Plus className="size-4" aria-hidden="true" />
            New invite
          </button>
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

      <PanelDashboard />

      <PanelTabs onEditCard={handleEditCard} />
    </main>
  )
}
