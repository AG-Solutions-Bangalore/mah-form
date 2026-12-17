export const PANEL_STATUSES = ['Not Required', 'Pending', 'Invite'] as const

export type PanelStatus = (typeof PANEL_STATUSES)[number]

/** Tab that is active when the page loads. */
export const DEFAULT_PANEL_STATUS: PanelStatus = 'Pending'

export type SwipeDirection = 'left' | 'right'

export type PanelId = string | number

/** Normalized panel record used by the UI. */
export interface PanelItem {
  id: PanelId
  /** First name, or the full name when the API only sends one name field. */
  firstName: string
  lastName?: string
  /** Reference shown next to the last name. */
  ref?: string
  /** Full name (`firstName` + `lastName`), used for labels and toasts. */
  name: string
  /** Comma-separated phone numbers as delivered by the API. */
  mobile?: string
  status: PanelStatus
}

export interface UpdatePanelStatusResponse {
  message?: string
}

export interface PanelTabDefinition {
  status: PanelStatus
  emptyTitle: string
  emptyHint: string
}

/** Tabs in display order. Pending is listed in the middle but opened by default. */
export const PANEL_TABS: readonly PanelTabDefinition[] = [
  {
    status: 'Not Required',
    emptyTitle: 'Nothing marked Not Required',
    emptyHint: 'Cards you set aside as Not Required will show up here.',
  },
  {
    status: 'Pending',
    emptyTitle: 'No pending panels',
    emptyHint: 'New requests waiting for a decision will show up here.',
  },
  {
    status: 'Invite',
    emptyTitle: 'No invites yet',
    emptyHint: 'Cards you invite from Pending or Not Required will show up here.',
  },
]

/**
 * Swipe rules:
 * - Pending: right -> Invite, left -> Not Required
 * - Not Required: either direction -> Invite
 * - Invite: either direction -> Not Required
 */
export function getSwipeTarget(
  currentStatus: PanelStatus,
  direction: SwipeDirection,
): PanelStatus {
  if (currentStatus === 'Pending') {
    return direction === 'right' ? 'Invite' : 'Not Required'
  }
  if (currentStatus === 'Not Required') {
    return 'Invite'
  }
  return 'Not Required'
}

export function isPanelStatus(value: unknown): value is PanelStatus {
  return (
    typeof value === 'string' &&
    (PANEL_STATUSES as readonly string[]).includes(value)
  )
}
