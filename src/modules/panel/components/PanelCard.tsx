import { memo } from 'react'
import { Phone } from 'lucide-react'
import { Card } from '@/components/ui/card'
import type { PanelItem } from '@/modules/panel/types'

/** "98450...,08026..." -> "98450..., 08026..." so numbers wrap at commas. */
function formatMobile(value: string): string {
  return value
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .join(', ')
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
  const mobile = item.mobile ? formatMobile(item.mobile) : undefined
  const hasSecondaryLine = Boolean(item.lastName || item.ref)

  return (
    <Card className="group/card bg-card transition-[box-shadow,translate,border-color] duration-300 ease-out hover:-translate-y-1 hover:border-border/80 hover:shadow-[0_12px_32px_-14px_rgba(15,23,42,0.24)] motion-reduce:transition-none motion-reduce:hover:translate-y-0">
      <div className="px-3 py-2.5 sm:px-4 sm:py-3">
        <h2 className="truncate text-sm font-semibold leading-[18px] text-card-foreground sm:text-[15px] sm:leading-5">
          {item.firstName}
        </h2>

        {hasSecondaryLine && (
          <div className="mt-0.5 grid grid-cols-2 gap-3 text-[11px] leading-4 text-muted-foreground sm:text-xs">
            <p className="truncate" title={item.lastName}>
              {item.lastName}
            </p>
            <p className="truncate text-right sm:text-left" title={item.ref}>
              {item.ref}
            </p>
          </div>
        )}

        {mobile && (
          <p className="mt-1.5 flex items-start gap-1.5 text-xs leading-[17px] text-muted-foreground sm:mt-2 sm:text-[13px] sm:leading-5">
            <Phone
              className="mt-[3px] size-3 shrink-0 sm:mt-1 sm:size-3.5"
              aria-hidden="true"
            />
            <span className="min-w-0 flex-1 break-words tabular-nums">
              {mobile}
            </span>
          </p>
        )}
      </div>
    </Card>
  )
})
