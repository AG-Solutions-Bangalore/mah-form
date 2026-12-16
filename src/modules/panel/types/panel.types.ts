export const PANEL_STATUSES = ['Not Required', 'Pending', 'Invite'] as const

export type PanelStatus = (typeof PANEL_STATUSES)[number]

/** Tab that is active when the page loads. */
export const DEFAULT_PANEL_STATUS: PanelStatus = 'Pending'

export type SwipeDirection = 'left' | 'right'

export type PanelId = string | number

/** Normalized panel record used by the UI. */
export interface PanelItem {
  id: PanelId
  name: string
  email?: string
  mobile?: string
  /** Secondary phone number (the API exposes mobile_1 / mobile_2). */
  mobileAlt?: string
  status: PanelStatus
  createdAt?: string
}

export interface UpdatePanelStatusResponse {
  message?: string
}

export interface PanelTabDefinition {
  status: PanelStatus
  hint: string
  emptyTitle: string
  emptyHint: string
}

/** Tabs in display order. Pending is listed in the middle but opened by default. */
export const PANEL_TABS: readonly PanelTabDefinition[] = [
  {
    status: 'Not Required',
    hint: 'Swipe any card to move it to Invite',
    emptyTitle: 'Nothing marked Not Required',
    emptyHint: 'Cards you set aside as Not Required will show up here.',
  },
  {
    status: 'Pending',
    hint: 'Swipe right for Invite, swipe left for Not Required',
    emptyTitle: 'No pending panels',
    emptyHint: 'New requests waiting for a decision will show up here.',
  },
  {
    status: 'Invite',
    hint: 'Swipe any card to move it to Not Required',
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
