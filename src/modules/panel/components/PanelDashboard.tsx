import { useMemo } from 'react'
import { Users } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { usePanelBoard } from '@/modules/panel/hooks'

interface FunctionGroup {
  name: string
  cards: number
  people: number
}

/**
 * Summary of rejected cards: for each function, how many cards are rejected
 * (sum of no_of_people over records with status Rejected).
 */
export function PanelDashboard() {
  const { rejectedItems, rejectedError, isInitialLoading } = usePanelBoard()

  const groups = useMemo(() => {
    const map = new Map<string, FunctionGroup>()
    for (const item of rejectedItems) {
      const name = item.functionName?.trim() || 'No function set'
      const group = map.get(name) ?? { name, cards: 0, people: 0 }
      group.cards += 1
      group.people += item.noOfPeople ?? 1
      map.set(name, group)
    }
    return [...map.values()].sort(
      (a, b) => b.cards - a.cards || a.name.localeCompare(b.name),
    )
  }, [rejectedItems])

  const totalCards = groups.reduce((sum, group) => sum + group.cards, 0)

  return (
    <Card className="mb-4 animate-fade-down overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-rejected-soft text-rejected">
            <Users className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold leading-tight text-foreground">
              Rejected
            </p>
            <p className="text-[11px] leading-tight text-muted-foreground">
              By function
            </p>
          </div>
        </div>
        <span className="inline-flex h-6 shrink-0 items-center rounded-full bg-rejected-soft px-2.5 text-[11px] font-semibold tabular-nums text-rejected">
          {totalCards} {totalCards === 1 ? 'card' : 'cards'}
        </span>
      </div>

      <div className="border-t border-border/60">
        {isInitialLoading ? (
          <div
            className="space-y-2 px-4 py-3"
            aria-busy="true"
            aria-label="Loading rejected cards"
          >
            <div className="h-3.5 w-1/2 animate-pulse rounded bg-muted" />
            <div className="h-3.5 w-2/3 animate-pulse rounded bg-muted" />
          </div>
        ) : groups.length === 0 ? (
          <p className="px-4 py-3 text-xs leading-relaxed text-muted-foreground">
            {rejectedError
              ? 'The Rejected list is unavailable right now.'
              : 'No Rejected records yet.'}
          </p>
        ) : (
          <ul className="max-h-44 overflow-y-auto py-1">
            {groups.map((group) => (
              <li
                key={group.name}
                className="flex items-center justify-between gap-3 px-4 py-1.5"
              >
                <span
                  className="min-w-0 truncate text-xs text-foreground"
                  title={group.name}
                >
                  {group.name}
                </span>
                <span className="flex shrink-0 items-baseline gap-1.5 tabular-nums">
                  <span className="text-sm font-semibold text-foreground">
                    {group.cards}
                  </span>
                  <span className="text-[10px] text-muted-foreground">
                    {group.cards === 1 ? '1 card' : `${group.cards} cards`}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  )
}
