import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { TriangleAlert } from 'lucide-react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import { usePanelBoard } from '@/modules/panel/hooks'
import {
  DEFAULT_PANEL_STATUS,
  PANEL_TABS,
  isPanelStatus,
  type PanelItem,
  type PanelStatus,
} from '@/modules/panel/types'
import { countByStatus } from '@/modules/panel/utils/panelBoard'
import { PanelList } from './PanelList'
import { STATUS_META } from './statusMeta'

const TAB_STORAGE_KEY = 'mah-form.active-tab-v2'

function readStoredTab(): PanelStatus | null {
  try {
    const value = window.localStorage.getItem(TAB_STORAGE_KEY)
    return isPanelStatus(value) ? value : null
  } catch {
    return null
  }
}

function writeStoredTab(status: PanelStatus): void {
  try {
    window.localStorage.setItem(TAB_STORAGE_KEY, status)
  } catch {
    // Storage can be blocked; the ?tab= URL param still survives a refresh.
  }
}

function readTabFromUrl(): PanelStatus | null {
  const value = new URLSearchParams(window.location.search).get('tab')
  return isPanelStatus(value) ? value : null
}

function writeTabToUrl(status: PanelStatus): void {
  const url = new URL(window.location.href)
  if (url.searchParams.get('tab') === status) return
  url.searchParams.set('tab', status)
  window.history.replaceState(window.history.state, '', url)
}

/** URL param first, then the saved tab, then Invite. */
function resolveInitialTab(): PanelStatus {
  const urlTab = readTabFromUrl()
  if (urlTab) writeStoredTab(urlTab)
  return urlTab ?? readStoredTab() ?? DEFAULT_PANEL_STATUS
}

/**
 * Three status tabs; Invite is active on first load.
 * The active tab lives in the URL (?tab=Invite) and is mirrored to
 * localStorage, so refreshing or reopening the page keeps the same tab.
 */
export function PanelTabs({
  onEditCard,
}: {
  onEditCard?: (item: PanelItem) => void
}) {
  const [activeTab, setActiveTab] = useState<PanelStatus>(resolveInitialTab)
  const activeIndex = PANEL_TABS.findIndex((tab) => tab.status === activeTab)
  const { items, isInitialLoading, listErrors } = usePanelBoard()
  const counts = useMemo(() => countByStatus(items), [items])

  // Keep the URL in sync on first load and follow browser back/forward.
  const initialTabRef = useRef(activeTab)
  useEffect(() => {
    writeTabToUrl(readTabFromUrl() ?? initialTabRef.current)

    const handlePopState = () => {
      setActiveTab(readTabFromUrl() ?? readStoredTab() ?? DEFAULT_PANEL_STATUS)
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  const handleTabChange = useCallback((value: string) => {
    if (!isPanelStatus(value)) return
    setActiveTab(value)
    writeStoredTab(value)
    writeTabToUrl(value)
  }, [])

  return (
    <Tabs
      value={activeTab}
      onValueChange={handleTabChange}
      className="w-full"
    >
      <TabsList className="relative grid h-12 w-full grid-cols-3 rounded-2xl border-0 bg-muted/70 p-1 shadow-none outline-none">
        {/* Sliding active-tab indicator */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-1 left-1 w-[calc((100%_-_0.5rem)/3)] rounded-xl bg-card shadow-[0_1px_2px_rgba(15,23,42,0.06),0_4px_10px_-4px_rgba(15,23,42,0.14)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] dark:bg-secondary dark:shadow-none"
          style={{ transform: `translateX(${activeIndex * 100}%)` }}
        />

        {PANEL_TABS.map((tab) => {
          const meta = STATUS_META[tab.status]
          const Icon = meta.icon
          const count = counts[tab.status]
          const hasError = listErrors[tab.status] !== undefined
          return (
            <TabsTrigger
              key={tab.status}
              value={tab.status}
              className="group relative z-10 flex h-10 min-w-0 items-center justify-center gap-1 rounded-xl bg-transparent px-1 text-[11px] font-medium text-muted-foreground shadow-none outline-none ring-0 transition-[color,background-color,transform] duration-200 hover:text-foreground focus:outline-none focus-visible:outline-none focus-visible:ring-0 focus-visible:bg-foreground/[0.05] active:scale-[0.97] data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none data-[state=active]:focus-visible:bg-transparent sm:gap-1.5 sm:px-2 sm:text-sm"
            >
              <Icon
                aria-hidden="true"
                className={cn(
                  'hidden size-4 shrink-0 text-muted-foreground transition-[color,transform] duration-300 group-data-[state=active]:scale-110 sm:block',
                  meta.activeIcon,
                )}
              />
              <span className="truncate">{tab.status}</span>
              {isInitialLoading ? (
                <span
                  aria-hidden="true"
                  className="inline-flex h-4.5 min-w-4.5 animate-pulse items-center justify-center rounded-full bg-foreground/[0.08]"
                />
              ) : hasError && count === 0 ? (
                <span
                  aria-hidden="true"
                  title="List endpoint unavailable"
                  className="inline-flex size-4.5 shrink-0 items-center justify-center rounded-full bg-not-required-soft text-not-required"
                >
                  <TriangleAlert className="size-3" />
                </span>
              ) : (
                <span
                  key={count}
                  className={cn(
                    'inline-flex h-4.5 min-w-4.5 shrink-0 animate-count-pop items-center justify-center rounded-full bg-foreground/[0.06] px-1 text-[10px] font-semibold leading-none tabular-nums text-muted-foreground transition-colors duration-200',
                    meta.activeCount,
                  )}
                >
                  {count}
                </span>
              )}
            </TabsTrigger>
          )
        })}
      </TabsList>

      {PANEL_TABS.map((tab) => (
        <TabsContent
          key={tab.status}
          value={tab.status}
          className="mt-3 animate-tab-panel"
        >
          <PanelList status={tab.status} onEditCard={onEditCard} />
        </TabsContent>
      ))}
    </Tabs>
  )
}
