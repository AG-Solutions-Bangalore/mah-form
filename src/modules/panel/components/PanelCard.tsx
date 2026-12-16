import { memo } from 'react'
import { CalendarDays, Mail, Phone } from 'lucide-react'
import { Card } from '@/components/ui/card'
import type { PanelItem } from '@/modules/panel/types'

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
}

/**
 * Presentational card for one panel record. Moving is handled by the
 * surrounding swipe wrapper. Memoized so pointer drags (which only touch
 * DOM styles) never re-render it.
 */
export const PanelCard = memo(function PanelCard({ item }: PanelCardProps) {
  const dateLabel = item.createdAt ? formatDate(item.createdAt) : undefined

  return (
    <Card className="group/card bg-card transition-[box-shadow,translate,border-color] duration-300 ease-out hover:-translate-y-1 hover:border-border/80 hover:shadow-[0_12px_32px_-14px_rgba(15,23,42,0.24)] motion-reduce:transition-none motion-reduce:hover:translate-y-0">
      <div className="p-3 sm:p-4">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-semibold leading-[18px] text-card-foreground sm:text-[15px] sm:leading-5">
            {item.name}
          </h2>
          <p className="mt-0.5 font-mono text-[10px] tracking-wide text-muted-foreground sm:mt-1 sm:text-[11px]">
            ID #{String(item.id)}
          </p>
        </div>

        {(item.email || item.mobile || item.mobileAlt || dateLabel) && (
          <dl className="mt-2.5 grid gap-1 text-xs text-muted-foreground sm:mt-3.5 sm:gap-1.5 sm:text-[13px]">
            {item.email && (
              <div className="flex items-center gap-2 sm:gap-2.5">
                <dt className="sr-only">Email</dt>
                <span
                  aria-hidden="true"
                  className="flex size-5 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground sm:size-6"
                >
                  <Mail className="size-3 sm:size-3.5" />
                </span>
                <dd className="truncate">{item.email}</dd>
              </div>
            )}
            {item.mobile && (
              <div className="flex items-center gap-2 sm:gap-2.5">
                <dt className="sr-only">Mobile</dt>
                <span
                  aria-hidden="true"
                  className="flex size-5 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground sm:size-6"
                >
                  <Phone className="size-3 sm:size-3.5" />
                </span>
                <dd className="tabular-nums">{item.mobile}</dd>
              </div>
            )}
            {item.mobileAlt && (
              <div className="flex items-center gap-2 sm:gap-2.5">
                <dt className="sr-only">Alternate mobile</dt>
                <span
                  aria-hidden="true"
                  className="flex size-5 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground sm:size-6"
                >
                  <Phone className="size-3 sm:size-3.5" />
                </span>
                <dd className="tabular-nums">{item.mobileAlt}</dd>
              </div>
            )}
            {dateLabel && (
              <div className="flex items-center gap-2 sm:gap-2.5">
                <dt className="sr-only">Created</dt>
                <span
                  aria-hidden="true"
                  className="flex size-5 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground sm:size-6"
                >
                  <CalendarDays className="size-3 sm:size-3.5" />
                </span>
                <dd>Added {dateLabel}</dd>
              </div>
            )}
          </dl>
        )}
      </div>
    </Card>
  )
})
