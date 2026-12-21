import {
  PANEL_STATUSES,
  type PanelItem,
  type PanelStatus,
} from '@/modules/panel/types'

/**
 * Precomputed, normalized view of one panel record used for client-side
 * search. Building it once per record keeps every keystroke to plain
 * substring checks instead of re-lowercasing / re-parsing fields.
 */
export interface PanelSearchEntry {
  id: string
  status: PanelStatus
  /** Lowercased searchable text (names, ref, function, title, raw mobile). */
  text: string
  /** Digit runs from the mobile numbers and id, separated by spaces. */
  digits: string
}

export interface ParsedSearchQuery {
  /** Normalized query (trimmed, lowercased, collapsed spaces). */
  raw: string
  textTokens: string[]
  digitTokens: string[]
  isEmpty: boolean
}

export interface PanelSearchResult {
  matchedIds: ReadonlySet<string>
  counts: Record<PanelStatus, number>
  total: number
}

/**
 * Cached per item object. `movePanelItem` keeps untouched records by
 * reference, so swiping a card only builds an entry for that one card.
 */
const entryCache = new WeakMap<PanelItem, { text: string; digits: string }>()

const PHONE_LIKE_TOKEN = /^[+\d()\-./]+$/

function normalizeText(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

function extractDigitRuns(value?: string): string {
  if (!value) return ''
  return (value.match(/\d+/g) ?? []).join(' ')
}

function getEntryFields(item: PanelItem): { text: string; digits: string } {
  const cached = entryCache.get(item)
  if (cached) return cached

  const text = normalizeText(
    [
      item.firstName,
      item.lastName,
      item.inviteName,
      item.ref,
      item.name,
      item.functionName,
      item.title,
      item.mobile,
    ]
      .filter(Boolean)
      .join(' '),
  )
  // Phone numbers and the numeric id are searchable by digits only, so
  // "+91 94483..." matches "94483" or "9194483".
  const digits = [
    extractDigitRuns(item.mobile),
    String(item.id).replace(/\D/g, ''),
  ]
    .filter(Boolean)
    .join(' ')

  const fields = { text, digits }
  entryCache.set(item, fields)
  return fields
}

/** One O(n) pass over the board; reused until `items` changes. */
export function buildPanelSearchIndex(
  items: readonly PanelItem[],
): PanelSearchEntry[] {
  return items.map((item) => {
    const { text, digits } = getEntryFields(item)
    return {
      id: String(item.id),
      status: item.status,
      text,
      digits,
    }
  })
}

/**
 * Splits the query into words. Every token must match (AND), so
 * "abhay 9448" finds Abhay whose mobile contains 9448.
 */
export function parseSearchQuery(raw: string): ParsedSearchQuery {
  const normalized = normalizeText(raw)
  const textTokens: string[] = []
  const digitTokens: string[] = []

  if (normalized) {
    for (const token of normalized.split(' ')) {
      if (token.length === 0) continue
      const digits = token.replace(/\D/g, '')
      if (digits.length > 0 && PHONE_LIKE_TOKEN.test(token)) {
        digitTokens.push(digits)
      } else {
        textTokens.push(token)
      }
    }
  }

  return {
    raw: normalized,
    textTokens,
    digitTokens,
    isEmpty: textTokens.length === 0 && digitTokens.length === 0,
  }
}

function matchesEntry(
  entry: PanelSearchEntry,
  query: ParsedSearchQuery,
): boolean {
  for (const token of query.textTokens) {
    if (!entry.text.includes(token)) return false
  }
  for (const token of query.digitTokens) {
    if (!entry.digits.includes(token)) return false
  }
  return true
}

/**
 * Scans the prebuilt index once and returns the matching ids plus how many
 * matches each tab has (so tab badges reflect the search too).
 * For ~10k records this is a couple of milliseconds.
 */
export function searchPanelIndex(
  index: readonly PanelSearchEntry[],
  query: ParsedSearchQuery,
): PanelSearchResult {
  const matchedIds = new Set<string>()
  const counts = Object.fromEntries(
    PANEL_STATUSES.map((status) => [status, 0]),
  ) as Record<PanelStatus, number>

  for (const entry of index) {
    if (query.isEmpty || matchesEntry(entry, query)) {
      matchedIds.add(entry.id)
      counts[entry.status] += 1
    }
  }

  return { matchedIds, counts, total: matchedIds.size }
}
