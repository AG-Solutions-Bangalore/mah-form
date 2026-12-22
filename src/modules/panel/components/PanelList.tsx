import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type RefCallback,
  type RefObject,
} from 'react'
import { Inbox, RefreshCw, SearchX, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { runViewTransition } from '@/lib/motion'
import { cn } from '@/lib/utils'
import { usePanelBoard, useWindowVirtualList } from '@/modules/panel/hooks'
import {
  PANEL_TABS,
  getPanelStatusLabel,
  getSwipeTarget,
  type PanelItem,
  type PanelStatus,
  type SwipeDirection,
} from '@/modules/panel/types'
import { PanelCard } from './PanelCard'
import { SwipeableCard } from './SwipeableCard'

/** Matches the list row gap used by the virtualizer (mobile/desktop average). */
const ROW_GAP_PX = 10
/** Row height assumed before a card has been measured. */
const ESTIMATED_ROW_HEIGHT_PX = 84
/** How long the first-visible cards keep the entrance animation enabled. */
const ENTRANCE_DURATION_MS = 700
const ENTRANCE_ROW_COUNT = 8

function viewTransitionName(id: PanelItem['id']): string {
  return `panel-card-${String(id).replace(/[^a-zA-Z0-9_-]/g, '-')}`
}

interface VirtualPanelRowProps {
  item: PanelItem
  index: number
  /** Absolute top offset inside the virtual list, in pixels. */
  top: number
  entranceEnabled: boolean
  leftTarget: PanelStatus | null
  rightTarget: PanelStatus | null
  disabled: boolean
  statusLabel: string
  getRowRef: (key: string) => RefCallback<HTMLLIElement>
  onSwipe: (item: PanelItem, direction: SwipeDirection) => void
  onEditCard?: (item: PanelItem) => void
}

/**
 * One mounted virtual row. Memoized so scrolling (which only changes the
 * rendered index range) does not re-render the cards that stay on screen.
 */
const VirtualPanelRow = memo(function VirtualPanelRow({
  item,
  index,
  top,
  entranceEnabled,
  leftTarget,
  rightTarget,
  disabled,
  statusLabel,
  getRowRef,
  onSwipe,
  onEditCard,
}: VirtualPanelRowProps) {
  const key = String(item.id)
  const animateEntrance = entranceEnabled && index < ENTRANCE_ROW_COUNT
  return (
    <SwipeableCard
      rowRef={getRowRef(key)}
      className={animateEntrance ? 'animate-card-in' : undefined}
      style={{
        position: 'absolute',
        top,
        left: 0,
        right: 0,
        viewTransitionName: viewTransitionName(item.id),
        animationDelay: animateEntrance ? `${index * 45}ms` : undefined,
      }}
      ariaLabel={`${item.name}, status ${statusLabel}`}
      leftTarget={leftTarget}
      rightTarget={rightTarget}
      disabled={disabled}
      onSwipe={(direction) => onSwipe(item, direction)}
    >
      <PanelCard item={item} onEdit={onEditCard} />
    </SwipeableCard>
  )
})

/** Content of one status tab: loading, error, empty and swipeable list. */
export function PanelList({
  status,
  onEditCard,
  matchedIds = null,
  searchTerm = '',
  onClearSearch,
  scrollContainerRef,
}: {
  status: PanelStatus
  /** Opens the card editor; wired on every tab's cards. */
  onEditCard?: (item: PanelItem) => void
  /** Ids that match the active search; null means no search is active. */
  matchedIds?: ReadonlySet<string> | null
  /** Normalized search text shown in the empty state. */
  searchTerm?: string
  onClearSearch?: () => void
  /** Outer board scroll container that owns native scrolling. */
  scrollContainerRef?: RefObject<HTMLElement | null>
}) {
  const { items, isInitialLoading, isRefreshing, listErrors, moveItem, refresh } =
    usePanelBoard()

  const statusLabel = getPanelStatusLabel(status)
  const tab = PANEL_TABS.find((definition) => definition.status === status)
  const list = useMemo(() => {
    const byStatus = items.filter((item) => item.status === status)
    if (!matchedIds) return byStatus
    return byStatus.filter((item) => matchedIds.has(String(item.id)))
  }, [items, status, matchedIds])
  const isSearching = matchedIds !== null
  const leftTarget = getSwipeTarget(status, 'left')
  const rightTarget = getSwipeTarget(status, 'right')
  const isReadOnly = leftTarget === null && rightTarget === null
  const listError = listErrors[status]

  // Only the cards near the scroll viewport are mounted; without this, a
  // list of 300+ (or 8000) swipeable cards makes the whole page hang.
  const keys = useMemo(() => list.map((item) => String(item.id)), [list])
  const { listRef, range, totalSize, offsetOf, getRowRef } =
    useWindowVirtualList({
      keys,
      estimateSize: ESTIMATED_ROW_HEIGHT_PX,
      gap: ROW_GAP_PX,
      scrollContainerRef,
    })

  // Entrance animation plays for the first rows of a freshly opened tab;
  // cards mounted later while scrolling appear instantly.
  const [entranceEnabled, setEntranceEnabled] = useState(true)
  const hasItems = list.length > 0
  useEffect(() => {
    if (isInitialLoading || !hasItems) return
    const timer = window.setTimeout(
      () => setEntranceEnabled(false),
      ENTRANCE_DURATION_MS,
    )
    return () => window.clearTimeout(timer)
  }, [isInitialLoading, hasItems])

  const handleSwipe = useCallback(
    (item: PanelItem, direction: SwipeDirection) => {
      const from = item.status
      const to = getSwipeTarget(from, direction)
      if (!to) return
      const fromIndex = items
        .filter((entry) => entry.status === from)
        .findIndex((entry) => String(entry.id) === String(item.id))

      let pending!: Promise<{ ok: boolean }>
      // One view transition covers the optimistic move (cards glide into place).
      runViewTransition(() => {
        pending = moveItem(item.id, to, 0)
      })

      void pending.then((result) => {
        if (!result.ok) return
        const firstName = item.firstName
        toast.success(`${firstName} moved to ${getPanelStatusLabel(to)}`, {
          description:
            listErrors[to] !== undefined
              ? 'Status saved on the server. The target list could not be refreshed, so it stays here for this session.'
              : 'Status updated on the server.',
          action: {
            label: 'Undo',
            onClick: () => {
              runViewTransition(() => {
                void moveItem(item.id, from, Math.max(0, fromIndex))
              })
            },
          },
        })
      })
    },
    [items, listErrors, moveItem],
  )

  return (
    <div className="space-y-2.5 pb-2">
      {listError && list.length > 0 && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-pending/25 bg-pending-soft/60 px-3 py-2 text-[11px] leading-relaxed text-foreground"
        >
          <TriangleAlert
            className="mt-0.5 size-3.5 shrink-0 text-pending"
            aria-hidden="true"
          />
          <p>
            Showing moves from this session only — the {statusLabel} list
            endpoint is unavailable (404).
          </p>
        </div>
      )}

      {isInitialLoading ? (
        <div
          className="space-y-2.5"
          aria-label={`Loading ${statusLabel} panels`}
          aria-busy="true"
        >
          {[0, 1, 2, 3, 4].map((key) => (
            <div
              key={key}
              className="animate-card-in rounded-2xl border border-border bg-card px-3 py-2.5 shadow-sm sm:px-4 sm:py-3"
              style={{ animationDelay: `${key * 60}ms` }}
            >
              <Skeleton className="h-4 w-2/5" />
              <div className="mt-2 grid grid-cols-2 gap-3">
                <Skeleton className="h-3 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
              </div>
              <div className="mt-2.5 flex items-center gap-1.5">
                <Skeleton className="size-3 rounded-full" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            </div>
          ))}
        </div>
      ) : listError && list.length === 0 ? (
        <div
          role="alert"
          className="flex animate-card-in flex-col items-center rounded-2xl border border-destructive/20 bg-card px-5 py-8 text-center shadow-sm"
        >
          <span className="flex size-11 items-center justify-center rounded-full bg-not-required-soft text-not-required">
            <TriangleAlert className="size-5" aria-hidden="true" />
          </span>
          <p className="mt-3 text-sm font-semibold text-foreground">
            Couldn't load the {statusLabel} list
          </p>
          <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted-foreground">
            {listError}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-4 h-8 gap-1.5 rounded-xl px-3 text-xs"
            onClick={() => void refresh()}
            disabled={isRefreshing}
          >
            <RefreshCw
              className={cn('size-3.5', isRefreshing && 'animate-spin')}
              aria-hidden="true"
            />
            Try again
          </Button>
        </div>
      ) : list.length === 0 ? (
        isSearching ? (
          <div className="flex animate-card-in flex-col items-center rounded-2xl border border-dashed border-input bg-card/70 px-5 py-10 text-center backdrop-blur-sm">
            <span className="flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <SearchX className="size-5" aria-hidden="true" />
            </span>
            <p className="mt-3 text-sm font-semibold text-foreground">
              No matches for &ldquo;{searchTerm}&rdquo;
            </p>
            <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted-foreground">
              No {statusLabel} cards match. The other tabs show their match
              counts above.
            </p>
            {onClearSearch && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-4 h-8 gap-1.5 rounded-xl px-3 text-xs"
                onClick={onClearSearch}
              >
                Clear search
              </Button>
            )}
          </div>
        ) : (
          <div className="flex animate-card-in flex-col items-center rounded-2xl border border-dashed border-input bg-card/70 px-5 py-10 text-center backdrop-blur-sm">
            <span className="flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <Inbox className="size-5" aria-hidden="true" />
            </span>
            <p className="mt-3 text-sm font-semibold text-foreground">
              {tab?.emptyTitle ?? `No ${statusLabel} panels`}
            </p>
            <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted-foreground">
              {tab?.emptyHint ?? 'Move a card here from another tab.'}
            </p>
          </div>
        )
      ) : (
        <ul
          ref={listRef}
          className="relative"
          style={{ height: totalSize }}
          aria-label={`${statusLabel} panels`}
        >
          {list.slice(range.start, range.end).map((item, offset) => {
            const index = range.start + offset
            const key = keys[index] as string
            return (
              <VirtualPanelRow
                key={key}
                item={item}
                index={index}
                top={offsetOf(index)}
                entranceEnabled={entranceEnabled}
                leftTarget={leftTarget}
                rightTarget={rightTarget}
                disabled={isReadOnly}
                statusLabel={statusLabel}
                getRowRef={getRowRef}
                onSwipe={handleSwipe}
                onEditCard={onEditCard}
              />
            )
          })}
        </ul>
      )}
    </div>
  )
}
