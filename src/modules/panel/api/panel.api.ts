import {
  INVITED_PANEL_STATUS,
  type CreateInvitePayload,
  type PanelApiStatus,
  type PanelEditPayload,
  type PanelFunctionOption,
  type PanelId,
  type PanelItem,
  type PanelStatus,
  type SendType,
  type UpdatePanelStatusResponse,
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

function toPositiveInt(value: unknown): number | undefined {
  const text = toText(value)
  if (!text) return undefined
  const parsed = Number.parseInt(text, 10)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined
}

function parseSendType(value: unknown): SendType | undefined {
  const text = toText(value)?.toLowerCase().replace(/[\s_-]+/g, '')
  if (!text) return undefined
  if (text === 'whatsapp' || text === 'wa') return 'whatsapp'
  if (text === 'call' || text === 'phone') return 'call'
  return undefined
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT'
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

const REF_KEYS = ['ref', 'reference', 'ref_name', 'refName']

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

  const rawName = pickText(raw, NAME_KEYS)
  let firstName = pickText(raw, ['first_name', 'firstName'])
  let lastName = pickText(raw, ['last_name', 'lastName'])

  // APIs that only send one name: first word becomes the first name.
  if (!firstName && rawName) {
    const [head, ...tail] = rawName.split(/\s+/)
    firstName = head
    if (!lastName && tail.length > 0) lastName = tail.join(' ')
  }

  const safeFirstName = firstName || `Panel #${String(id)}`
  const name =
    [firstName, lastName].filter(Boolean).join(' ') ||
    rawName ||
    safeFirstName

  // Newer records split the numbers into mobile_no_1/mobile_no_2 and keep a
  // space-separated copy in mobile_no; older ones only have comma lists.
  const mobile1 = pickText(raw, ['mobile_no_1', 'mobileNo1'])
  const mobile2 = pickText(raw, ['mobile_no_2', 'mobileNo2'])
  const mobileFromParts = [mobile1, mobile2].filter(Boolean).join(', ')

  return {
    id,
    firstName: safeFirstName,
    lastName,
    ref: pickText(raw, REF_KEYS),
    name,
    mobile: mobileFromParts || pickText(raw, MOBILE_KEYS),
    mobile1,
    mobile2,
    status: parseApiStatus(raw.status) ?? fallbackStatus,
    inviteName: pickText(raw, ['invite_name', 'inviteName']),
    title: pickText(raw, ['title']),
    functionName: pickText(raw, ['function_name', 'functionName']),
    noOfPeople: toPositiveInt(raw.no_of_people ?? raw.noOfPeople),
    mobile1SendType: parseSendType(
      raw.mobile_1_send_type ?? raw.mobile1SendType,
    ),
    mobile2SendType: parseSendType(
      raw.mobile_2_send_type ?? raw.mobile2SendType,
    ),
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
 * GET panel-pending-list/Invited — the finished invites.
 * They are not a board tab; they only feed the "people going" summary.
 */
export async function fetchInvitedPanels(
  signal?: AbortSignal,
): Promise<PanelItem[]> {
  const payload = await request(
    encodeEndpoint(`panel-pending-list/${INVITED_PANEL_STATUS}`),
    { signal },
  )
  return normalizePanelList(payload, 'Invite')
}

/** GET panel-get-data/{id} — one record with all invite fields. */
export function getPanelDataEndpoint(id: PanelId): string {
  return `panel-get-data/${encodeURIComponent(String(id))}`
}

export async function fetchPanelDetails(
  id: PanelId,
  signal?: AbortSignal,
): Promise<PanelItem> {
  const payload = await request(getPanelDataEndpoint(id), { signal })
  const record =
    isRecord(payload) && isRecord(payload.data)
      ? payload.data
      : isRecord(payload)
        ? payload
        : undefined
  if (!record) {
    throw new ApiError('The panel details response was empty.')
  }
  return normalizePanelItem(record, 'Invite', 0)
}

/**
 * GET panel-fetch-function — function dropdown options.
 *
 * The route currently fails server-side (its controller method expects a
 * route parameter the route never passes), so callers must treat a rejection
 * as "no list available" and offer a manual field instead.
 */
export async function fetchPanelFunctions(
  signal?: AbortSignal,
): Promise<PanelFunctionOption[]> {
  const payload = await request('panel-fetch-function', { signal })
  const options: PanelFunctionOption[] = []
  const seen = new Set<string>()

  for (const raw of extractRecords(payload)) {
    const record = isRecord(raw) ? raw : undefined
    const name = record
      ? pickText(record, ['function_name', 'functionName', 'name', 'title'])
      : toText(raw)
    if (!name || seen.has(name.toLowerCase())) continue
    seen.add(name.toLowerCase())
    options.push({
      id: (record && toPanelId(record.id)) ?? name,
      name,
    })
  }

  return options.sort((a, b) => a.name.localeCompare(b.name))
}

/** PUT panel-update-data/{id} — saves the editable invite fields. */
export function getPanelUpdateDataEndpoint(id: PanelId): string {
  return `panel-update-data/${encodeURIComponent(String(id))}`
}

export async function updatePanelData(
  id: PanelId,
  data: PanelEditPayload,
): Promise<{ message?: string }> {
  const body = new URLSearchParams({
    invite_name: data.inviteName,
    title: data.title,
    function_name: data.functionName,
    no_of_people: String(data.noOfPeople),
    mobile_1_send_type: data.mobile1SendType,
    mobile_2_send_type: data.mobile2SendType,
  })

  // Same rule as the status endpoint: form-urlencoded only.
  const payload = await request(getPanelUpdateDataEndpoint(id), {
    method: 'PUT',
    body: body.toString(),
    contentType: 'application/x-www-form-urlencoded',
  })

  if (isRecord(payload)) {
    if (payload.success === false || payload.status === false) {
      throw new ApiError(
        toText(payload.message) ?? 'The server rejected the invite update.',
      )
    }
    return { message: toText(payload.message) }
  }

  return {}
}

/** POST panel-create-invite — creates a new record in the Invite list. */
export async function createPanelInvite(
  data: CreateInvitePayload,
): Promise<{ message?: string }> {
  const body = new URLSearchParams({
    first_name: data.firstName,
    last_name: data.lastName,
    ref: data.ref,
    mobile_no_1: data.mobileNo1,
    mobile_no_2: data.mobileNo2,
    invite_name: data.inviteName,
    title: data.title,
    function_name: data.functionName,
    no_of_people: String(data.noOfPeople),
    mobile_1_send_type: data.mobile1SendType,
    mobile_2_send_type: data.mobile2SendType,
  })

  const payload = await request('panel-create-invite', {
    method: 'POST',
    body: body.toString(),
    contentType: 'application/x-www-form-urlencoded',
  })

  if (isRecord(payload)) {
    if (payload.success === false || payload.status === false) {
      throw new ApiError(
        toText(payload.message) ?? 'The server rejected the new invite.',
      )
    }
    return { message: toText(payload.message) }
  }

  return {}
}

/**
 * PUT panel-update-status/{id} with `status` = Pending | Invite | Not Required
 * (or Invited when an invite is finished).
 *
 * The endpoint only reads form-urlencoded bodies: a JSON body returns the
 * same success message but clears the record's status, making it disappear
 * from every list. Always send `application/x-www-form-urlencoded`.
 */
export async function updatePanelStatus(
  id: PanelId,
  status: PanelApiStatus,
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
