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

const REQUEST_TIMEOUT_MS = 20_000

/** Error thrown by the API layer; `status` is undefined for network failures. */
export class ApiError extends Error {
  status: number | undefined

  constructor(message: string, status?: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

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

interface RequestOptions {
  method?: 'GET' | 'PUT'
  body?: string
  contentType?: string
  signal?: AbortSignal
}

async function request(
  path: string,
  { method = 'GET', body, contentType, signal }: RequestOptions = {},
): Promise<unknown> {
  const controller = new AbortController()
  const abortFromCaller = () => controller.abort()
  signal?.addEventListener('abort', abortFromCaller)
  const timeout = window.setTimeout(
    () => controller.abort('timeout'),
    REQUEST_TIMEOUT_MS,
  )

  try {
    const response = await fetch(baseURL + path, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body && { 'Content-Type': contentType ?? 'application/json' }),
      },
      body,
      signal: controller.signal,
    })

    if (!response.ok) {
      let message: string | undefined
      try {
        const data: unknown = await response.json()
        if (isRecord(data)) message = toText(data.message)
      } catch {
        // Non-JSON error body; fall back to a generic message.
      }
      throw new ApiError(
        message ??
          (response.status === 404
            ? 'The API endpoint was not found (404).'
            : `Request failed with status ${response.status}.`),
        response.status,
      )
    }

    if (response.status === 204) return undefined
    const text = await response.text()
    if (!text) return undefined
    try {
      return JSON.parse(text) as unknown
    } catch {
      return undefined
    }
  } catch (error) {
    if (error instanceof ApiError) throw error
    if (signal?.aborted) throw error
    if (controller.signal.aborted) {
      throw new ApiError('The request timed out. Please try again.')
    }
    throw new ApiError(
      'Unable to reach the server. Check your connection and try again.',
    )
  } finally {
    window.clearTimeout(timeout)
    signal?.removeEventListener('abort', abortFromCaller)
  }
}

/** List endpoint for a status, e.g. `panel-pending-list/Not Required`. */
export function getPanelListEndpoint(status: PanelStatus): string {
  return `panel-pending-list/${status}`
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

/** Maps legacy/alternate status spellings from the API to the UI status. */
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
 * GET panel-pending-list/{status}
 * (Pending, Not Required, Invite). Space is sent as %20 in the URL.
 */
export async function fetchPanelList(
  status: PanelStatus,
  signal?: AbortSignal,
): Promise<PanelItem[]> {
  const payload = await request(encodeEndpoint(getPanelListEndpoint(status)), {
    signal,
  })
  return normalizePanelList(payload, status)
}

/**
 * PUT panel-update-status/{id} with `status` = Pending | Invite | Not Required.
 *
 * The endpoint only reads form-urlencoded bodies: a JSON body returns the
 * same success message but clears the record's status, making it disappear
 * from every list. Always send `application/x-www-form-urlencoded`.
 */
export async function updatePanelStatus(
  id: PanelId,
  status: PanelStatus,
): Promise<UpdatePanelStatusResponse> {
  const payload = await request(
    `panel-update-status/${encodeURIComponent(String(id))}`,
    {
      method: 'PUT',
      body: `status=${encodeURIComponent(status)}`,
      contentType: 'application/x-www-form-urlencoded',
    },
  )

  if (isRecord(payload)) {
    if (payload.success === false || payload.status === false) {
      throw new ApiError(
        toText(payload.message) ?? 'The server rejected the status update.',
      )
    }
    return { message: toText(payload.message) }
  }

  return {}
}

/** True when the server answered 404 (route or record missing). */
export function isNotFoundError(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404
}

/** Human-friendly message for any error thrown by the API layer. */
export function getApiErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  return 'Something went wrong. Please try again.'
}
