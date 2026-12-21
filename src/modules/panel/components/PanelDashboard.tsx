import { useMemo } from 'react'
import { Users } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { usePanelBoard } from '@/modules/panel/hooks'

interface FunctionGroup {
  name: string
  people: number
  invites: number
}

/**
 * Summary of finished invites: for each function, how many people are going
 * (sum of no_of_people over records with status Invited).
 */
export function PanelDashboard() {
  const { invitedItems, invitedError, isInitialLoading } = usePanelBoard()

  const groups = useMemo(() => {
    const map = new Map<string, FunctionGroup>()
    for (const item of invitedItems) {
      const name = item.functionName?.trim() || 'No function set'
      const group = map.get(name) ?? { name, people: 0, invites: 0 }
      group.people += item.noOfPeople ?? 1
      group.invites += 1
      map.set(name, group)
    }
    return [...map.values()].sort(
      (a, b) => b.people - a.people || a.name.localeCompare(b.name),
    )
  }, [invitedItems])

  const totalPeople = groups.reduce((sum, group) => sum + group.people, 0)

  return (
    <Card className="mb-4 animate-fade-down overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-invite-soft text-invite">
            <Users className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold leading-tight text-foreground">
              People going
            </p>
            <p className="text-[11px] leading-tight text-muted-foreground">
              By function
            </p>
          </div>
        </div>
        <span className="inline-flex h-6 shrink-0 items-center rounded-full bg-invite-soft px-2.5 text-[11px] font-semibold tabular-nums text-invite">
          {totalPeople} {totalPeople === 1 ? 'person' : 'people'}
        </span>
      </div>

      <div className="border-t border-border/60">
        {isInitialLoading ? (
          <div
            className="space-y-2 px-4 py-3"
            aria-busy="true"
            aria-label="Loading people going"
          >
            <div className="h-3.5 w-1/2 animate-pulse rounded bg-muted" />
            <div className="h-3.5 w-2/3 animate-pulse rounded bg-muted" />
          </div>
        ) : groups.length === 0 ? (
          <p className="px-4 py-3 text-xs leading-relaxed text-muted-foreground">
            {invitedError
              ? 'The Invited list is unavailable right now.'
              : 'No finished invites yet. Press Finish on an invite to add people here.'}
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
                    {group.people}
                  </span>
                  <span className="text-[10px] text-muted-foreground">
                    {group.invites === 1
                      ? '1 invite'
                      : `${group.invites} invites`}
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
