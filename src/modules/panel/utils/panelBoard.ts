import {
  PANEL_STATUSES,
  type PanelId,
  type PanelItem,
  type PanelStatus,
} from '@/modules/panel/types'

/**
 * Moves one item to a new status without mutating the input.
 * `index` is the position inside the target status group (defaults to the top).
 */
export function movePanelItem(
  items: PanelItem[],
  id: PanelId,
  to: PanelStatus,
  index = 0,
): PanelItem[] {
  const moving = items.find((item) => String(item.id) === String(id))
  if (!moving || moving.status === to) return items

  const moved: PanelItem = { ...moving, status: to }
  const rest = items.filter((item) => String(item.id) !== String(id))
  const targetGroup = rest.filter((item) => item.status === to)

  if (targetGroup.length === 0) return [...rest, moved]

  const anchor =
    targetGroup[Math.max(0, Math.min(index, targetGroup.length - 1))]
  const anchorPosition = rest.indexOf(anchor)
  const insertAfter = index >= targetGroup.length
  const position = insertAfter ? anchorPosition + 1 : anchorPosition
  return [...rest.slice(0, position), moved, ...rest.slice(position)]
}

/**
 * Priority used when a record comes back from more than one status list.
 * Pending wins, since the list endpoints currently return the same records
 * for every status (the status path segment is ignored by the API).
 */
const DUPLICATE_OWNER_PRIORITY: readonly PanelStatus[] = [
  'Pending',
  'Not Required',
  'Invite',
  'Invited',
]

/**
 * Combines freshly fetched lists into one item array without duplicating
 * records across tabs.
 *
 * - `fetched`: successful list responses per status.
 * - `failed`: statuses whose list request failed; their current cards
 *   (including moves made this session) are kept.
 *
 * When the same id appears in several status lists, it stays only in its
 * known status (if still present there), otherwise in the highest-priority
 * status that returned it. Once the API filters lists by status properly,
 * duplicates never occur and every record simply lands in its own tab.
 */
export function mergePanelLists(
  fetched: Partial<Record<PanelStatus, PanelItem[]>>,
  failed: readonly PanelStatus[],
  current: PanelItem[],
): PanelItem[] {
  const knownStatus = new Map(
    current.map((item) => [String(item.id), item.status]),
  )
  const failedSet = new Set(failed)
  const candidates = new Map<PanelStatus, PanelItem[]>()

  for (const status of PANEL_STATUSES) {
    const fresh = fetched[status]
    if (fresh) {
      const seen = new Set<string>()
      const unique: PanelItem[] = []
      for (const item of fresh) {
        const id = String(item.id)
        if (seen.has(id)) continue
        seen.add(id)
        unique.push(item)
      }
      candidates.set(status, unique)
    } else if (failedSet.has(status)) {
      candidates.set(
        status,
        current.filter((item) => item.status === status),
      )
    }
  }

  const appearances = new Map<string, Set<PanelStatus>>()
  for (const [status, list] of candidates) {
    for (const item of list) {
      const id = String(item.id)
      let set = appearances.get(id)
      if (!set) {
        set = new Set()
        appearances.set(id, set)
      }
      set.add(status)
    }
  }

  const ownerOf = (id: string): PanelStatus | undefined => {
    const set = appearances.get(id)
    if (!set) return undefined
    const known = knownStatus.get(id)
    if (known && set.has(known)) return known
    return DUPLICATE_OWNER_PRIORITY.find((status) => set.has(status))
  }

  const next: PanelItem[] = []
  for (const status of PANEL_STATUSES) {
    for (const item of candidates.get(status) ?? []) {
      if (ownerOf(String(item.id)) === status) next.push(item)
    }
  }
  return next
}

/** Counts items per status. */
export function countByStatus(
  items: PanelItem[],
): Record<PanelStatus, number> {
  const counts = Object.fromEntries(
    PANEL_STATUSES.map((status) => [status, 0]),
  ) as Record<PanelStatus, number>
  for (const item of items) counts[item.status] += 1
  return counts
}
