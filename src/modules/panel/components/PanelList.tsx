import { ArrowLeftRight, Inbox, RefreshCw, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { runViewTransition } from '@/lib/motion'
import { cn } from '@/lib/utils'
import { usePanelBoard } from '@/modules/panel/hooks'
import {
  PANEL_TABS,
  getSwipeTarget,
  type PanelItem,
  type PanelStatus,
  type SwipeDirection,
} from '@/modules/panel/types'
import { PanelCard } from './PanelCard'
import { SwipeableCard } from './SwipeableCard'

function viewTransitionName(id: PanelItem['id']): string {
  return `panel-card-${String(id).replace(/[^a-zA-Z0-9_-]/g, '-')}`
}

/** Content of one status tab: loading, error, empty and swipeable list. */
export function PanelList({ status }: { status: PanelStatus }) {
  const { items, isInitialLoading, isRefreshing, listErrors, moveItem, refresh } =
    usePanelBoard()

  const tab = PANEL_TABS.find((definition) => definition.status === status)
  const list = items.filter((item) => item.status === status)
  const leftTarget = getSwipeTarget(status, 'left')
  const rightTarget = getSwipeTarget(status, 'right')
  const listError = listErrors[status]

  const handleSwipe = (item: PanelItem, direction: SwipeDirection) => {
    const from = item.status
    const to = getSwipeTarget(from, direction)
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
      const firstName = item.name.split(/\s+/)[0] ?? item.name
      toast.success(`${firstName} moved to ${to}`, {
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
  }

  return (
    <div className="space-y-3">
      <div className="flex min-h-6 items-center gap-1.5 px-1 text-xs leading-snug text-muted-foreground">
        <ArrowLeftRight className="size-3.5 shrink-0" aria-hidden="true" />
        <p>{tab?.hint}</p>
      </div>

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
            Showing moves from this session only — the {status} list endpoint
            is unavailable (404).
          </p>
        </div>
      )}

      {isInitialLoading ? (
        <div
          className="space-y-3"
          aria-label={`Loading ${status} panels`}
          aria-busy="true"
        >
          {[0, 1, 2].map((key) => (
            <div
              key={key}
              className="animate-card-in rounded-2xl border border-border bg-card p-4 shadow-sm"
              style={{ animationDelay: `${key * 70}ms` }}
            >
              <div className="flex items-center gap-3.5">
                <Skeleton className="size-11 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3.5 w-2/5" />
                  <Skeleton className="h-3 w-1/5" />
                </div>
                <Skeleton className="h-5 w-16 rounded-full" />
              </div>
              <div className="mt-4 space-y-2">
                <Skeleton className="h-3 w-3/5" />
                <Skeleton className="h-3 w-2/5" />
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
            Couldn't load the {status} list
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
        <div className="flex animate-card-in flex-col items-center rounded-2xl border border-dashed border-input bg-card/70 px-5 py-10 text-center backdrop-blur-sm">
          <span className="flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <Inbox className="size-5" aria-hidden="true" />
          </span>
          <p className="mt-3 text-sm font-semibold text-foreground">
            {tab?.emptyTitle ?? `No ${status} panels`}
          </p>
          <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted-foreground">
            {tab?.emptyHint ?? 'Move a card here from another tab.'}
          </p>
        </div>
      ) : (
        <ul className="space-y-3" aria-label={`${status} panels`}>
          {list.map((item, index) => (
            <SwipeableCard
              key={String(item.id)}
              className="animate-card-in"
              style={{
                animationDelay: `${Math.min(index, 6) * 45}ms`,
                viewTransitionName: viewTransitionName(item.id),
              }}
              ariaLabel={`${item.name}, status ${status}`}
              leftTarget={leftTarget}
              rightTarget={rightTarget}
              onSwipe={(direction) => handleSwipe(item, direction)}
            >
              {(swipe) => (
                <PanelCard
                  item={item}
                  leftTarget={leftTarget}
                  rightTarget={rightTarget}
                  onMove={swipe}
                />
              )}
            </SwipeableCard>
          ))}
        </ul>
      )}
    </div>
  )
}
