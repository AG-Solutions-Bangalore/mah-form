import { memo } from 'react'
import { Pencil, Phone } from 'lucide-react'
import { Card } from '@/components/ui/card'
import type { PanelItem } from '@/modules/panel/types'
import { splitMobileNumbers } from '@/modules/panel/utils/invite'

export interface PanelCardProps {
  item: PanelItem
  /** When provided, an edit button is shown on the card (Invite tab only). */
  onEdit?: (item: PanelItem) => void
}

/**
 * Presentational card for one panel record. Moving is handled by the
 * surrounding swipe wrapper. Memoized so pointer drags (which only touch
 * DOM styles) never re-render it.
 */
export const PanelCard = memo(function PanelCard({
  item,
  onEdit,
}: PanelCardProps) {
  const mobile = splitMobileNumbers(item.mobile).join(', ') || undefined
  const hasSecondaryLine = Boolean(item.lastName || item.ref)

  return (
    <Card className="group/card relative bg-card transition-[box-shadow,translate,border-color] duration-300 ease-out hover:-translate-y-1 hover:border-border/80 hover:shadow-[0_12px_32px_-14px_rgba(15,23,42,0.24)] motion-reduce:transition-none motion-reduce:hover:translate-y-0">
      {onEdit && (
        <button
          type="button"
          data-no-swipe
          onClick={() => onEdit(item)}
          aria-label={`Edit invite for ${item.name}`}
          title="Edit invite"
          className="absolute right-2 top-2 z-10 inline-flex size-7 items-center justify-center rounded-lg border border-border/70 bg-card/90 text-muted-foreground shadow-sm backdrop-blur transition-[color,background-color,border-color,scale] duration-200 hover:border-invite/40 hover:bg-invite-soft hover:text-invite focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 active:scale-95 sm:right-2.5 sm:top-2.5"
        >
          <Pencil className="size-3.5" aria-hidden="true" />
        </button>
      )}

      <div className="px-3 py-2.5 sm:px-4 sm:py-3">
        <h2 className="truncate pr-8 text-sm font-semibold leading-[18px] text-card-foreground sm:pr-9 sm:text-[15px] sm:leading-5">
          {item.firstName}
        </h2>

        {hasSecondaryLine && (
          <div className="mt-0.5 grid grid-cols-2 gap-3 pr-8 text-[11px] leading-4 text-muted-foreground sm:pr-9 sm:text-xs">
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
