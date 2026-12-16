import axios from 'axios'
import type {
  PanelId,
  PanelItem,
  PanelStatus,
  UpdatePanelStatusResponse,
} from '@/modules/panel/types'

const DEFAULT_API_BASE_URL = 'https://agsdemo.in/taskapi/public/api/'

const baseURL = (
  import.meta.env.VITE_API_BASE_URL || DEFAULT_API_BASE_URL
).replace(/\/+$/, '/')

export const apiClient = axios.create({
  baseURL,
  timeout: 20_000,
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
})

type UnknownRecord = Record<string, unknown>

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function toText(value: unknown): string | undefined {
  if (typeof value === 'string') {
    const trimmed = value.trim()
    return trimmed.length > 0 ? trimmed : undefined
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value)
  }
  return undefined
}

function pickText(record: UnknownRecord, keys: string[]): string | undefined {
  for (const key of keys) {
    const value = toText(record[key])
    if (value !== undefined) return value
  }
  return undefined
}

function toPanelId(value: unknown): PanelId | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim().length > 0) return value.trim()
  return undefined
}

/**
 * List routes per status. The first entry is the documented endpoint;
 * later entries are tried only when a route answers 404, so the board keeps
 * working if the backend names a route slightly differently.
 */
export const PANEL_LIST_ENDPOINTS: Record<
  PanelStatus,
  readonly string[]
> = {
  Pending: ['panel-pending-list/Pending'],
  Invite: ['panel-invite-list/Invite'],
  'Not Required': [
    'panel-not-interested-list/Not Interested',
    'panel-not-required-list/Not Required',
  ],
}

/** Primary list path for a status (used in messages and error states). */
export function getPanelListEndpoint(status: PanelStatus): string {
  return PANEL_LIST_ENDPOINTS[status][0] ?? ''
}

function encodeEndpoint(path: string): string {
  return path.split('/').map(encodeURIComponent).join('/')
}

const LIST_KEYS = [
  'data',
  'result',
  'records',
  'items',
  'list',
  'panel_data',
  'panelData',
  'panels',
]

/**
 * The API may wrap its list in a plain array, a Laravel paginator
 * ({ data: [...] }) or another envelope. Find the first array of records.
 */
function extractRecords(payload: unknown, depth = 0): unknown[] {
  if (Array.isArray(payload)) return payload
  if (!isRecord(payload) || depth > 4) return []

  for (const key of LIST_KEYS) {
    const value = payload[key]
    if (Array.isArray(value)) return value
  }
  for (const key of LIST_KEYS) {
    const value = payload[key]
    if (isRecord(value)) {
      const nested = extractRecords(value, depth + 1)
      if (nested.length > 0) return nested
    }
  }
  for (const value of Object.values(payload)) {
    if (Array.isArray(value) && value.some(isRecord)) return value
  }
  return []
}

const NAME_KEYS = [
  'full_name',
  'fullName',
  'name',
  'panel_name',
  'panelName',
  'customer_name',
  'customerName',
  'candidate_name',
  'candidateName',
  'member_name',
  'memberName',
  'title',
  'username',
]

const EMAIL_KEYS = [
  'email',
  'email_id',
  'emailId',
  'email_address',
  'emailAddress',
  'mail',
]

const MOBILE_KEYS = [
  'mobile',
  'mobile_no',
  'mobileNo',
  'mobile_number',
  'mobileNumber',
  'mobile_1',
  'mobile1',
  'phone',
  'phone_no',
  'phoneNo',
  'phone_number',
  'phoneNumber',
  'contact',
  'contact_no',
  'contactNo',
  'contact_number',
  'contactNumber',
  'whatsapp',
]

const MOBILE_ALT_KEYS = [
  'mobile_2',
  'mobile2',
  'alternate_mobile',
  'alternateMobile',
  'phone_2',
  'phone2',
]

const DATE_KEYS = ['created_at', 'createdAt', 'date', 'submitted_at', 'submittedAt']

/**
 * The UI label is "Not Required" while the existing backend still uses
 * "Not Interested"; translate at the API boundary.
 */
const API_STATUS_VALUE: Record<PanelStatus, string> = {
  Pending: 'Pending',
  Invite: 'Invite',
  'Not Required': 'Not Interested',
}

function parseApiStatus(value: unknown): PanelStatus | undefined {
  const text = toText(value)?.toLowerCase().replace(/[\s_-]+/g, ' ')
  if (!text) return undefined
  if (text === 'not interested' || text === 'not required') {
    return 'Not Required'
  }
  if (text === 'pending') return 'Pending'
  if (text === 'invite' || text === 'invited') return 'Invite'
  return undefined
}

function normalizePanelItem(
  raw: UnknownRecord,
  fallbackStatus: PanelStatus,
  index: number,
): PanelItem {
  const id =
    toPanelId(raw.id) ??
    toPanelId(raw.panel_id) ??
    toPanelId(raw.panelId) ??
    toPanelId(raw.user_id) ??
    toPanelId(raw.userId) ??
    toPanelId(raw.uuid) ??
    toPanelId(raw._id) ??
    index + 1

  const email = pickText(raw, EMAIL_KEYS)
  const firstName = pickText(raw, ['first_name', 'firstName'])
  const lastName = pickText(raw, ['last_name', 'lastName'])
  const combinedName = [firstName, lastName].filter(Boolean).join(' ')
  const name =
    pickText(raw, NAME_KEYS) ||
    combinedName ||
    email ||
    `Panel #${String(id)}`

  return {
    id,
    name,
    email,
    mobile: pickText(raw, MOBILE_KEYS),
    mobileAlt: pickText(raw, MOBILE_ALT_KEYS),
    status: parseApiStatus(raw.status) ?? fallbackStatus,
    createdAt: pickText(raw, DATE_KEYS),
  }
}

/** Normalize any list response shape into PanelItem[]. */
export function normalizePanelList(
  payload: unknown,
  fallbackStatus: PanelStatus,
): PanelItem[] {
  return extractRecords(payload)
    .filter(isRecord)
    .map((raw, index) => normalizePanelItem(raw, fallbackStatus, index))
}

/**
 * GET the list for a status, e.g. panel-pending-list/Pending.
 * Falls back to alternative route names when a route answers 404.
 */
export async function fetchPanelList(
  status: PanelStatus,
  signal?: AbortSignal,
): Promise<PanelItem[]> {
  const endpoints = PANEL_LIST_ENDPOINTS[status]
  let lastError: unknown = new Error('No list endpoint configured.')

  for (const endpoint of endpoints) {
    try {
      const { data } = await apiClient.get<unknown>(encodeEndpoint(endpoint), {
        signal,
      })
      return normalizePanelList(data, status)
    } catch (error) {
      lastError = error
      if (isNotFoundError(error) && !axios.isCancel(error)) continue
      throw error
    }
  }

  throw lastError
}

/** PUT panel-update-status/{id} with body { status } */
export async function updatePanelStatus(
  id: PanelId,
  status: PanelStatus,
): Promise<UpdatePanelStatusResponse> {
  const { data } = await apiClient.put<unknown>(
    `panel-update-status/${encodeURIComponent(String(id))}`,
    { status: API_STATUS_VALUE[status] },
  )

  if (isRecord(data)) {
    if (data.success === false || data.status === false) {
      throw new Error(
        toText(data.message) ?? 'The server rejected the status update.',
      )
    }
    return { message: toText(data.message) }
  }

  return {}
}

/** True when the server answered 404 (route or record missing). */
export function isNotFoundError(error: unknown): boolean {
  return axios.isAxiosError(error) && error.response?.status === 404
}

/** Human-friendly message for any error thrown by the API layer. */
export function getApiErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const data: unknown = error.response?.data
    if (isRecord(data)) {
      const message = toText(data.message)
      if (message) return message
    }
    if (error.code === 'ECONNABORTED') {
      return 'The request timed out. Please try again.'
    }
    if (!error.response) {
      return 'Unable to reach the server. Check your connection and try again.'
    }
    if (error.response.status === 404) {
      return 'The API endpoint was not found (404).'
    }
    return `Request failed with status ${error.response.status}.`
  }
  if (error instanceof Error) return error.message
  return 'Something went wrong. Please try again.'
}
