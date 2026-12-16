import { memo } from 'react'
import { CalendarDays, Mail, Phone } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import type {
  PanelItem,
  PanelStatus,
  SwipeDirection,
} from '@/modules/panel/types'
import { STATUS_META } from './statusMeta'

const AVATAR_GRADIENTS = [
  'from-sky-500 to-indigo-500',
  'from-emerald-500 to-teal-600',
  'from-amber-500 to-orange-600',
  'from-rose-500 to-pink-600',
  'from-violet-500 to-purple-600',
  'from-cyan-500 to-blue-600',
] as const

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '#'
  const letters = parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
  return letters || '#'
}

function getAvatarGradient(name: string): string {
  let hash = 0
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0
  }
  return AVATAR_GRADIENTS[hash % AVATAR_GRADIENTS.length] ?? AVATAR_GRADIENTS[0]
}

const DATE_FORMATTER = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

function formatDate(value: string): string | undefined {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return undefined
  return DATE_FORMATTER.format(date)
}

export interface PanelCardProps {
  item: PanelItem
  leftTarget: PanelStatus | null
  rightTarget: PanelStatus | null
  /** Trigger the same exit animation as a swipe. */
  onMove?: (direction: SwipeDirection) => void
  /** Disable the move buttons while the card is animating out. */
  busy?: boolean
}

/**
 * Presentational card for one panel record with explicit move actions.
 * Memoized so pointer drags (which only touch DOM styles) never re-render it.
 */
export const PanelCard = memo(function PanelCard({
  item,
  leftTarget,
  rightTarget,
  onMove,
  busy = false,
}: PanelCardProps) {
  const dateLabel = item.createdAt ? formatDate(item.createdAt) : undefined
  const statusMeta = STATUS_META[item.status]

  const actions: Array<{ direction: SwipeDirection; target: PanelStatus }> = []
  if (leftTarget) actions.push({ direction: 'left', target: leftTarget })
  if (rightTarget && rightTarget !== leftTarget) {
    actions.push({ direction: 'right', target: rightTarget })
  }

  return (
    <Card className="group/card bg-card transition-[box-shadow,translate,border-color] duration-300 ease-out hover:-translate-y-1 hover:border-border/80 hover:shadow-[0_12px_32px_-14px_rgba(15,23,42,0.24)] motion-reduce:transition-none motion-reduce:hover:translate-y-0">
      <div className="p-4">
        <div className="flex items-start gap-3.5">
          <div
            aria-hidden="true"
            className={cn(
              'flex size-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-sm font-semibold tracking-wide text-white shadow-sm ring-1 ring-black/5 transition-[scale] duration-300 ease-out group-hover/card:scale-105',
              getAvatarGradient(item.name),
            )}
          >
            {getInitials(item.name)}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <h2 className="truncate pt-0.5 text-[15px] font-semibold leading-5 text-card-foreground">
                {item.name}
              </h2>
              <Badge variant={statusMeta.badge} className="shrink-0">
                <span
                  aria-hidden="true"
                  className="size-1.5 rounded-full bg-current opacity-80"
                />
                {item.status}
              </Badge>
            </div>
            <p className="mt-1 font-mono text-[11px] tracking-wide text-muted-foreground">
              ID #{String(item.id)}
            </p>
          </div>
        </div>

        {(item.email || item.mobile || item.mobileAlt || dateLabel) && (
          <dl className="mt-3.5 grid gap-1.5 text-[13px] text-muted-foreground">
            {item.email && (
              <div className="flex items-center gap-2.5">
                <dt className="sr-only">Email</dt>
                <span
                  aria-hidden="true"
                  className="flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground"
                >
                  <Mail className="size-3.5" />
                </span>
                <dd className="truncate">{item.email}</dd>
              </div>
            )}
            {item.mobile && (
              <div className="flex items-center gap-2.5">
                <dt className="sr-only">Mobile</dt>
                <span
                  aria-hidden="true"
                  className="flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground"
                >
                  <Phone className="size-3.5" />
                </span>
                <dd className="tabular-nums">{item.mobile}</dd>
              </div>
            )}
            {item.mobileAlt && (
              <div className="flex items-center gap-2.5">
                <dt className="sr-only">Alternate mobile</dt>
                <span
                  aria-hidden="true"
                  className="flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground"
                >
                  <Phone className="size-3.5" />
                </span>
                <dd className="tabular-nums">{item.mobileAlt}</dd>
              </div>
            )}
            {dateLabel && (
              <div className="flex items-center gap-2.5">
                <dt className="sr-only">Created</dt>
                <span
                  aria-hidden="true"
                  className="flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground"
                >
                  <CalendarDays className="size-3.5" />
                </span>
                <dd>Added {dateLabel}</dd>
              </div>
            )}
          </dl>
        )}
      </div>

      {actions.length > 0 && (
        <div className="flex items-center gap-2 border-t border-border/70 bg-muted/30 px-4 py-2.5">
          {actions.map((action) => {
            const meta = STATUS_META[action.target]
            const Icon = meta.icon
            return (
              <Button
                key={action.direction}
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => onMove?.(action.direction)}
                className={cn(
                  'h-8 flex-1 gap-1.5 rounded-lg px-2.5 text-xs font-semibold shadow-none transition-[color,background-color,border-color,scale] duration-200 active:scale-[0.97]',
                  meta.actionButton,
                )}
              >
                <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                {action.target}
              </Button>
            )
          })}
        </div>
      )}
    </Card>
  )
})
