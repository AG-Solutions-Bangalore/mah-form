import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react'
import { Search, TriangleAlert, X } from 'lucide-react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import { usePanelBoard } from '@/modules/panel/hooks'
import {
  DEFAULT_PANEL_STATUS,
  PANEL_TABS,
  getPanelStatusLabel,
  isPanelStatus,
  type PanelItem,
  type PanelStatus,
} from '@/modules/panel/types'
import { countByStatus } from '@/modules/panel/utils/panelBoard'
import {
  buildPanelSearchIndex,
  parseSearchQuery,
  searchPanelIndex,
} from '@/modules/panel/utils/search'
import { PanelList } from './PanelList'
import { STATUS_META } from './statusMeta'

const TAB_STORAGE_KEY = 'mah-form.active-tab-v2'
const VISIBLE_PANEL_TABS = PANEL_TABS.filter((tab) => tab.status !== 'Pending')

function toVisibleTab(status: PanelStatus | null): PanelStatus | null {
  return status && status !== 'Pending' ? status : null
}

function readStoredTab(): PanelStatus | null {
  try {
    const value = window.localStorage.getItem(TAB_STORAGE_KEY)
    return isPanelStatus(value) ? toVisibleTab(value) : null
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
  return isPanelStatus(value) ? toVisibleTab(value) : null
}

function writeTabToUrl(status: PanelStatus): void {
  const url = new URL(window.location.href)
  if (url.searchParams.get('tab') === status) return
  url.searchParams.set('tab', status)
  window.history.replaceState(window.history.state, '', url)
}

/** URL param first, then the saved tab, then RECP. */
function resolveInitialTab(): PanelStatus {
  const urlTab = readTabFromUrl()
  if (urlTab) writeStoredTab(urlTab)
  return urlTab ?? readStoredTab() ?? DEFAULT_PANEL_STATUS
}

/**
 * Three visible status tabs (Pending is hidden); RECP is active on first
 * load. The active tab lives in the URL (?tab=RECP) and is mirrored to
 * localStorage, so refreshing or reopening the page keeps the same tab.
 * Tab values match the API status names (PTR / RECP / Rejected).
 */
export function PanelTabs({
  onEditCard,
  header,
  scrollContainerRef,
}: {
  onEditCard?: (item: PanelItem) => void
  /** Board header rendered inside the sticky top block. */
  header?: ReactNode
  /** Outer board scroll container shared by the sticky top and lists. */
  scrollContainerRef?: RefObject<HTMLElement | null>
}) {
  const [activeTab, setActiveTab] = useState<PanelStatus>(resolveInitialTab)
  const activeIndex = VISIBLE_PANEL_TABS.findIndex(
    (tab) => tab.status === activeTab,
  )
  const { items, isInitialLoading, listErrors } = usePanelBoard()
  const counts = useMemo(() => countByStatus(items), [items])

  // Search: typing updates the input immediately while the filter runs in a
  // deferred render; the index is built once per `items` change and cached
  // per record, so each keystroke only scans pre-lowercased strings.
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query)
  const parsedQuery = useMemo(
    () => parseSearchQuery(deferredQuery),
    [deferredQuery],
  )
  const searchIndex = useMemo(() => buildPanelSearchIndex(items), [items])
  const searchResult = useMemo(
    () =>
      parsedQuery.isEmpty
        ? null
        : searchPanelIndex(searchIndex, parsedQuery),
    [searchIndex, parsedQuery],
  )
  const matchedIds = searchResult?.matchedIds ?? null
  const displayCounts = searchResult?.counts ?? counts
  const searchTerm = searchResult ? deferredQuery.trim() : ''

  const handleClearSearch = useCallback(() => setQuery(''), [])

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

  const handleTabChange = useCallback(
    (value: string) => {
      if (!isPanelStatus(value) || value === 'Pending') return
      setActiveTab(value)
      writeStoredTab(value)
      writeTabToUrl(value)
      // Each tab starts at the top of its own list.
      scrollContainerRef?.current?.scrollTo({ top: 0, behavior: 'instant' })
    },
    [scrollContainerRef],
  )

  return (
    <Tabs
      value={activeTab}
      onValueChange={handleTabChange}
      className="flex w-full flex-col"
    >
      <div className="sticky top-0 z-20 -mx-4 bg-background px-4 pb-0.5 pt-4 sm:-mx-6 sm:px-6 sm:pt-6">
        {header}
        <div role="search" className="relative mb-3">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && query !== '') {
                event.preventDefault()
                setQuery('')
              }
            }}
            placeholder="Search name, mobile, ref or function"
            aria-label="Search panels"
            autoComplete="off"
            spellCheck={false}
            className="h-10 w-full rounded-xl border border-input bg-background pl-9 pr-10 text-sm text-foreground shadow-sm outline-none transition-[border-color,box-shadow] duration-200 placeholder:text-muted-foreground/70 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25 [&::-webkit-search-cancel-button]:appearance-none"
          />
          {query !== '' && (
            <button
              type="button"
              onClick={handleClearSearch}
              aria-label="Clear search"
              title="Clear search"
              className="absolute right-1.5 top-1/2 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          )}
        </div>
        <p className="sr-only" role="status">
          {searchResult
            ? `${searchResult.total} matching card${searchResult.total === 1 ? '' : 's'}`
            : ''}
        </p>

        <TabsList className="relative grid h-12 w-full shrink-0 grid-cols-3 rounded-2xl border-0 bg-muted/70 p-1 shadow-none outline-none">
          {/* Sliding active-tab indicator */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-1 left-1 w-[calc((100%_-_0.5rem)/3)] rounded-xl bg-card shadow-[0_1px_2px_rgba(15,23,42,0.06),0_4px_10px_-4px_rgba(15,23,42,0.14)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] dark:bg-secondary dark:shadow-none"
            style={{ transform: `translateX(${activeIndex * 100}%)` }}
          />

          {VISIBLE_PANEL_TABS.map((tab) => {
            const meta = STATUS_META[tab.status]
            const Icon = meta.icon
            const count = displayCounts[tab.status]
            const total = counts[tab.status]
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
                <span className="truncate sm:hidden">
                  {tab.shortLabel ?? getPanelStatusLabel(tab.status)}
                </span>
                <span className="hidden truncate sm:inline">
                  {getPanelStatusLabel(tab.status)}
                </span>
                {isInitialLoading ? (
                  <span
                    aria-hidden="true"
                    className="inline-flex h-4.5 min-w-4.5 animate-pulse items-center justify-center rounded-full bg-foreground/[0.08]"
                  />
                ) : hasError && total === 0 ? (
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
                    title={
                      searchResult
                        ? `${count} match${count === 1 ? '' : 'es'} of ${total}`
                        : undefined
                    }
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
        {/* Soft fade so cards dissolve under the pinned controls. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-full h-3 bg-gradient-to-b from-background to-transparent"
        />
      </div>

      {VISIBLE_PANEL_TABS.map((tab) => (
        <TabsContent
          key={tab.status}
          value={tab.status}
          className="mt-3 flex flex-col animate-tab-panel"
        >
          <PanelList
            status={tab.status}
            onEditCard={onEditCard}
            matchedIds={matchedIds}
            searchTerm={searchTerm}
            onClearSearch={handleClearSearch}
            scrollContainerRef={scrollContainerRef}
          />
        </TabsContent>
      ))}
    </Tabs>
  )
}
