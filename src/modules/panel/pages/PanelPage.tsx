import { useCallback, useEffect, useRef, useState } from 'react'
import { LayoutDashboard, Plus, RefreshCw } from 'lucide-react'
import { ThemeToggle } from '@/components/theme-toggle'
import { cn } from '@/lib/utils'
import { PanelTabs } from '@/modules/panel/components'
import { usePanelBoard } from '@/modules/panel/hooks'
import { PanelBoardProvider } from '@/modules/panel/store/PanelBoardProvider'
import type { PanelItem } from '@/modules/panel/types'
import { PanelDashboardPage } from './PanelDashboardPage'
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
  | { kind: 'dashboard' }

const VIEW_PARAM = 'view'
const DASHBOARD_VIEW = 'dashboard'

function isDashboardInUrl(): boolean {
  const value = new URLSearchParams(window.location.search).get(VIEW_PARAM)
  return value === DASHBOARD_VIEW
}

/**
 * Keeps the dashboard view in the URL (`?view=dashboard`) so refreshing the
 * page or browser back/forward lands on the same screen instead of losing it.
 */
function writeDashboardToUrl(open: boolean, mode: 'push' | 'replace'): void {
  const url = new URL(window.location.href)
  const current = url.searchParams.get(VIEW_PARAM)
  if (open) {
    if (current === DASHBOARD_VIEW) return
    url.searchParams.set(VIEW_PARAM, DASHBOARD_VIEW)
  } else {
    if (current === null) return
    url.searchParams.delete(VIEW_PARAM)
  }
  const state = {
    ...(window.history.state ?? {}),
    panelView: open ? DASHBOARD_VIEW : null,
  }
  if (mode === 'push') {
    window.history.pushState(state, '', url)
  } else {
    window.history.replaceState(state, '', url)
  }
}

function resolveInitialView(): PanelView {
  return isDashboardInUrl() ? { kind: 'dashboard' } : { kind: 'board' }
}

function PanelBoardContent() {
  const { isInitialLoading, isRefreshing, refresh } = usePanelBoard()
  const [view, setView] = useState<PanelView>(resolveInitialView)
  const scrollContainerRef = useRef<HTMLDivElement>(null)

  // Browser back/forward between the board and the dashboard.
  useEffect(() => {
    const handlePopState = () => {
      setView((current) => {
        if (isDashboardInUrl()) return { kind: 'dashboard' }
        return current.kind === 'dashboard' ? { kind: 'board' } : current
      })
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  const handleEditCard = useCallback((item: PanelItem) => {
    setView({ kind: 'edit', item })
  }, [])
  const handleCreate = useCallback(() => {
    setView({ kind: 'create' })
  }, [])
  const handleOpenDashboard = useCallback(() => {
    writeDashboardToUrl(true, 'push')
    setView({ kind: 'dashboard' })
  }, [])
  const handleBack = useCallback(() => {
    writeDashboardToUrl(false, 'replace')
    setView({ kind: 'board' })
  }, [])

  if (view.kind === 'edit') {
    return <PanelEditPage item={view.item} onBack={handleBack} />
  }
  if (view.kind === 'create') {
    return <PanelEditPage onBack={handleBack} />
  }
  if (view.kind === 'dashboard') {
    return <PanelDashboardPage onBack={handleBack} />
  }

  // The whole board scrolls natively inside one viewport-sized container so
  // wheel/touch scrolling feels the same anywhere the cursor is (list, search,
  // tabs, header, margins). Header, search and tabs stay pinned via `sticky`.
  return (
    <main className="relative h-dvh w-full overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-80 bg-[radial-gradient(60%_100%_at_50%_0%,hsl(var(--primary)/0.06),transparent_70%)]"
      />

      <div
        ref={scrollContainerRef}
        className="relative h-full overflow-x-hidden overflow-y-auto overscroll-contain"
      >
        <div className="mx-auto w-full max-w-xl px-4 pb-4 sm:px-6">
          <PanelTabs
            scrollContainerRef={scrollContainerRef}
            onEditCard={handleEditCard}
            header={
              <header className="mb-3 flex animate-fade-down items-start justify-between gap-3 sm:mb-4">
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={handleOpenDashboard}
                    aria-label="Open dashboard and export data"
                    title="Open dashboard & export to Excel"
                    className="inline-flex size-9 items-center justify-center rounded-xl border border-border/70 bg-card/80 text-muted-foreground shadow-sm backdrop-blur transition-[color,background-color,border-color,translate,scale] duration-200 hover:-translate-y-px hover:border-border hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 active:scale-95"
                  >
                    <LayoutDashboard className="size-4" aria-hidden="true" />
                  </button>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleCreate}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border/70 bg-card/80 px-2.5 text-xs font-medium text-foreground shadow-sm backdrop-blur transition-[color,background-color,border-color,translate,scale] duration-200 hover:-translate-y-px hover:border-border hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 active:scale-95 sm:px-3"
                  >
                    <Plus className="size-4" aria-hidden="true" />
                    New RECP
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
            }
          />
        </div>
      </div>
    </main>
  )
}
