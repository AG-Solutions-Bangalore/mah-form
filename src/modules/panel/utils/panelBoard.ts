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
