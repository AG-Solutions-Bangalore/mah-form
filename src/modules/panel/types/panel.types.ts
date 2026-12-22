/** Status values used by the API (list paths and panel-update-status). */
export const PANEL_STATUSES = ['PTR', 'Pending', 'RECP', 'Rejected'] as const

export type PanelStatus = (typeof PANEL_STATUSES)[number]

/** Visible label for each status (same as the backend value). */
export const PANEL_STATUS_LABELS: Record<PanelStatus, string> = {
  PTR: 'PTR',
  Pending: 'Pending',
  RECP: 'RECP',
  Rejected: 'Rejected',
}

export function getPanelStatusLabel(status: PanelStatus): string {
  return PANEL_STATUS_LABELS[status]
}

/** Status of the last board tab (GET panel-pending-list/Rejected). */
export const REJECTED_PANEL_STATUS = 'Rejected' as const

/** Every status value accepted by panel-update-status/{id}. */
export type PanelApiStatus = PanelStatus

/** How an invite is delivered to a mobile number. */
export type SendType = 'whatsapp' | 'call'

/** Fixed honorifics for the invite name dropdown. */
export const INVITE_TITLE_OPTIONS = ['Mr', 'Mrs', 'Smt', 'Shri'] as const

/** Tab that is active when the page loads. */
export const DEFAULT_PANEL_STATUS: PanelStatus = 'RECP'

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

/** Tabs in display order. RECP is listed third but opened by default. */
export const PANEL_TABS: readonly PanelTabDefinition[] = [
  {
    status: 'PTR',
    shortLabel: 'PTR',
    emptyTitle: 'Nothing marked PTR',
    emptyHint: 'Cards you set aside as PTR will show up here.',
  },
  {
    status: 'Pending',
    emptyTitle: 'No pending panels',
    emptyHint: 'New requests waiting for a decision will show up here.',
  },
  {
    status: 'RECP',
    shortLabel: 'RECP',
    emptyTitle: 'No RECP yet',
    emptyHint: 'Cards you move to RECP from Pending, PTR or Rejected will show up here.',
  },
  {
    status: 'Rejected',
    shortLabel: 'Rejected',
    emptyTitle: 'No rejected cards yet',
    emptyHint: 'Rejected cards will show up here.',
  },
]

/**
 * Swipe rules:
 * - Pending: right -> RECP, left -> PTR
 * - PTR: either direction -> RECP
 * - RECP: either direction -> PTR
 * - Rejected: right -> RECP, left -> PTR
 */
export function getSwipeTarget(
  currentStatus: PanelStatus,
  direction: SwipeDirection,
): PanelStatus | null {
  if (currentStatus === 'Pending' || currentStatus === 'Rejected') {
    return direction === 'right' ? 'RECP' : 'PTR'
  }
  if (currentStatus === 'PTR') {
    return 'RECP'
  }
  return 'PTR'
}

export function isPanelStatus(value: unknown): value is PanelStatus {
  return (
    typeof value === 'string' &&
    (PANEL_STATUSES as readonly string[]).includes(value)
  )
}
