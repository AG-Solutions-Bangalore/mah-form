export const PANEL_STATUSES = [
  'Not Required',
  'Pending',
  'Invite',
  'Invited',
] as const

export type PanelStatus = (typeof PANEL_STATUSES)[number]

/**
 * Status the API stores once an invite is finished. It is also the fourth,
 * read-only board tab (GET panel-pending-list/Invited) and feeds the
 * "people going" summary.
 */
export const INVITED_PANEL_STATUS = 'Invited' as const

/** Every status value accepted by panel-update-status/{id}. */
export type PanelApiStatus = PanelStatus

/** How an invite is delivered to a mobile number. */
export type SendType = 'whatsapp' | 'call'

/** Fixed honorifics for the invite name dropdown. */
export const INVITE_TITLE_OPTIONS = ['Mr', 'Mrs', 'Smt', 'Shri'] as const

/** Tab that is active when the page loads. */
export const DEFAULT_PANEL_STATUS: PanelStatus = 'Invite'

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
  /** First mobile slot from the API (mobile_no_1). */
  mobile1?: string
  /** Second mobile slot from the API (mobile_no_2). */
  mobile2?: string
  status: PanelStatus
  /** Name the invite is addressed to; pre-filled from first + last name. */
  inviteName?: string
  /** Honorific picked from INVITE_TITLE_OPTIONS. */
  title?: string
  /** Function the person is invited to. */
  functionName?: string
  /** How many people this invite covers. */
  noOfPeople?: number
  /** Delivery choice saved for the first mobile number. */
  mobile1SendType?: SendType
  /** Delivery choice saved for the second mobile number. */
  mobile2SendType?: SendType
}

/** Editable invite fields sent to panel-update-data/{id}. */
export interface PanelEditPayload {
  inviteName: string
  title: string
  functionName: string
  noOfPeople: number
  mobile1SendType: SendType
  mobile2SendType: SendType
}

/** New invite fields sent to panel-create-invite. */
export interface CreateInvitePayload {
  firstName: string
  lastName: string
  ref: string
  mobileNo1: string
  mobileNo2: string
  inviteName: string
  title: string
  functionName: string
  noOfPeople: number
  mobile1SendType: SendType
  mobile2SendType: SendType
}

/** One option from panel-fetch-function. */
export interface PanelFunctionOption {
  id: PanelId
  name: string
}

export interface UpdatePanelStatusResponse {
  message?: string
}

export interface PanelTabDefinition {
  status: PanelStatus
  /** Compact label used on small screens where four tabs share the row. */
  shortLabel?: string
  emptyTitle: string
  emptyHint: string
}

/** Tabs in display order. Invite is listed third but opened by default. */
export const PANEL_TABS: readonly PanelTabDefinition[] = [
  {
    status: 'Not Required',
    shortLabel: 'Not Req.',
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
  {
    status: 'Invited',
    emptyTitle: 'No finished invites yet',
    emptyHint: 'Invites you finish will show up here.',
  },
]

/**
 * Swipe rules:
 * - Pending: right -> Invite, left -> Not Required
 * - Not Required: either direction -> Invite
 * - Invite: either direction -> Not Required
 * - Invited: read-only, no swipe targets
 */
export function getSwipeTarget(
  currentStatus: PanelStatus,
  direction: SwipeDirection,
): PanelStatus | null {
  if (currentStatus === 'Invited') return null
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
