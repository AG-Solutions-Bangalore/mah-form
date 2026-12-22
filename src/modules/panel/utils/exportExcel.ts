import * as XLSX from 'xlsx-js-style'
import {
  PANEL_STATUSES,
  getPanelStatusLabel,
  type PanelItem,
  type PanelStatus,
  type SendType,
} from '@/modules/panel/types'

type Cell = XLSX.CellObject

export type ExportColumnKey =
  | 'id'
  | 'title'
  | 'firstName'
  | 'lastName'
  | 'fullName'
  | 'inviteName'
  | 'reference'
  | 'mobile1'
  | 'mobile2'
  | 'mobile'
  | 'function'
  | 'noOfPeople'
  | 'status'
  | 'mobile1SendType'
  | 'mobile2SendType'

export interface ExportColumn {
  key: ExportColumnKey
  /** Column heading written to the Excel sheet and shown in the picker. */
  header: string
  /** Min/max column width in characters; actual width fits the longest value. */
  minWidth: number
  maxWidth: number
  value: (item: PanelItem) => string | number
}

/**
 * Every column the dashboard can export, in the canonical left-to-right order.
 * The picker uses this list; only the selected keys are written to the sheet.
 */
export const EXPORT_COLUMNS: readonly ExportColumn[] = [
  { key: 'id', header: 'ID', minWidth: 8, maxWidth: 12, value: (item) => String(item.id) },
  { key: 'title', header: 'Title', minWidth: 7, maxWidth: 10, value: (item) => item.title ?? '' },
  { key: 'firstName', header: 'First Name', minWidth: 16, maxWidth: 24, value: (item) => item.firstName },
  { key: 'lastName', header: 'Last Name', minWidth: 16, maxWidth: 28, value: (item) => item.lastName ?? '' },
  { key: 'fullName', header: 'Full Name', minWidth: 22, maxWidth: 38, value: (item) => item.name },
  { key: 'inviteName', header: 'RECP Name', minWidth: 20, maxWidth: 34, value: (item) => item.inviteName ?? '' },
  { key: 'reference', header: 'Reference', minWidth: 12, maxWidth: 24, value: (item) => item.ref ?? '' },
  { key: 'mobile1', header: 'Mobile 1', minWidth: 15, maxWidth: 18, value: (item) => item.mobile1 ?? '' },
  { key: 'mobile2', header: 'Mobile 2', minWidth: 15, maxWidth: 18, value: (item) => item.mobile2 ?? '' },
  { key: 'mobile', header: 'Mobile', minWidth: 22, maxWidth: 36, value: (item) => item.mobile ?? '' },
  { key: 'function', header: 'Function', minWidth: 16, maxWidth: 32, value: (item) => item.functionName ?? '' },
  { key: 'noOfPeople', header: 'No. of People', minWidth: 13, maxWidth: 17, value: (item) => item.noOfPeople ?? '' },
  { key: 'status', header: 'Status', minWidth: 12, maxWidth: 16, value: (item) => getPanelStatusLabel(item.status) },
  { key: 'mobile1SendType', header: 'Mobile 1 Send Type', minWidth: 15, maxWidth: 22, value: (item) => formatSendType(item.mobile1SendType) },
  { key: 'mobile2SendType', header: 'Mobile 2 Send Type', minWidth: 15, maxWidth: 22, value: (item) => formatSendType(item.mobile2SendType) },
]

/** All export columns selected by default. */
export const DEFAULT_EXPORT_COLUMNS: readonly ExportColumnKey[] = EXPORT_COLUMNS.map(
  (column) => column.key,
)

/** Resolve picker keys to column definitions, keeping canonical order. */
function resolveColumns(keys?: readonly ExportColumnKey[]): ExportColumn[] {
  if (!keys || keys.length === 0) return [...EXPORT_COLUMNS]
  const selected = new Set(keys)
  const columns = EXPORT_COLUMNS.filter((column) => selected.has(column.key))
  return columns.length > 0 ? columns : [...EXPORT_COLUMNS]
}

function textWidth(value: unknown): number {
  return String(value ?? '').length
}

function computeColumnWidths(
  headers: readonly string[],
  rows: ReadonlyArray<ReadonlyArray<unknown>>,
  bounds: ReadonlyArray<{ min: number; max: number }>,
): number[] {
  return headers.map((header, col) => {
    let longest = textWidth(header)
    for (const row of rows) {
      longest = Math.max(longest, textWidth(row[col]))
    }
    const { min, max } = bounds[col] ?? { min: 12, max: 30 }
    // +3 leaves room for Excel's cell padding and the filter arrow.
    return Math.min(max, Math.max(min, longest + 3))
  })
}

const COLORS = {
  headerBg: 'FF145C4C',
  headerBorder: 'FF0D4035',
  sectionBg: 'FF1F7A66',
  tableHeaderBg: 'FFE3F1EC',
  tableHeaderText: 'FF145C4C',
  zebra: 'FFF4F9F7',
  white: 'FFFFFFFF',
  border: 'FFD3E0DB',
  text: 'FF1F2937',
  muted: 'FF6B7280',
  totalBg: 'FFD6ECE4',
  totalBorder: 'FF9CC5B8',
  summaryTitle: 'FF145C4C',
} as const

interface StatusStyle {
  fill: string
  color: string
}

const STATUS_STYLES: Record<PanelStatus, StatusStyle> = {
  RECP: { fill: 'FFDCFCE7', color: 'FF166534' },
  Rejected: { fill: 'FFEDE9FE', color: 'FF5B21B6' },
  Pending: { fill: 'FFFEF3C7', color: 'FF92400E' },
  PTR: { fill: 'FFFEE2E2', color: 'FF991B1B' },
}

const SEND_TYPE_STYLES: Record<SendType, StatusStyle> = {
  whatsapp: { fill: 'FFE0F2FE', color: 'FF075985' },
  call: { fill: 'FFFEF3C7', color: 'FF92400E' },
}

const thinBorder = (rgb: string) => ({
  top: { style: 'thin' as const, color: { rgb } },
  bottom: { style: 'thin' as const, color: { rgb } },
  left: { style: 'thin' as const, color: { rgb } },
  right: { style: 'thin' as const, color: { rgb } },
})

const HEADER_STYLE = {
  font: { bold: true, sz: 11, color: { rgb: 'FFFFFFFF' }, name: 'Calibri' },
  fill: { patternType: 'solid' as const, fgColor: { rgb: COLORS.headerBg } },
  alignment: {
    horizontal: 'center' as const,
    vertical: 'center' as const,
    wrapText: true,
  },
  border: {
    top: { style: 'thin' as const, color: { rgb: COLORS.headerBorder } },
    bottom: { style: 'medium' as const, color: { rgb: COLORS.headerBorder } },
    left: { style: 'thin' as const, color: { rgb: COLORS.headerBorder } },
    right: { style: 'thin' as const, color: { rgb: COLORS.headerBorder } },
  },
}

function bodyStyle(options: {
  zebra: boolean
  align?: 'left' | 'center' | 'right'
  bold?: boolean
  color?: string
  fill?: string
  wrap?: boolean
}) {
  return {
    font: {
      sz: 10,
      name: 'Calibri',
      bold: options.bold ?? false,
      color: { rgb: options.color ?? COLORS.text },
    },
    fill: {
      patternType: 'solid' as const,
      fgColor: {
        rgb: options.fill ?? (options.zebra ? COLORS.zebra : COLORS.white),
      },
    },
    alignment: {
      horizontal: options.align ?? 'left',
      vertical: 'center' as const,
      wrapText: options.wrap ?? true,
    },
    border: thinBorder(COLORS.border),
  }
}

function styleCell(
  sheet: XLSX.WorkSheet,
  row: number,
  col: number,
  style: unknown,
): Cell {
  const address = XLSX.utils.encode_cell({ r: row, c: col })
  let cell = sheet[address] as Cell | undefined
  if (!cell) {
    cell = { t: 's', v: '' }
    sheet[address] = cell
  }
  cell.s = style
  return cell
}

function formatSendType(value?: SendType): string {
  if (value === 'whatsapp') return 'WhatsApp'
  if (value === 'call') return 'Call'
  return ''
}

function toExportRow(
  item: PanelItem,
  columns: readonly ExportColumn[],
): Array<string | number> {
  return columns.map((column) => column.value(item))
}

function buildRecordsSheet(
  items: readonly PanelItem[],
  columns: readonly ExportColumn[],
): XLSX.WorkSheet {
  const headers = columns.map((column) => column.header)
  const dataRows = items.map((item) => toExportRow(item, columns))
  const sheet = XLSX.utils.aoa_to_sheet([headers, ...dataRows])

  const headerRow = 0
  const lastCol = columns.length - 1
  const colIndex = (key: ExportColumnKey) =>
    columns.findIndex((column) => column.key === key)
  const fullNameCol = colIndex('fullName')
  const noOfPeopleCol = colIndex('noOfPeople')

  // Header row
  for (let col = 0; col <= lastCol; col += 1) {
    styleCell(sheet, headerRow, col, HEADER_STYLE)
  }

  // Data rows — styling is driven by the column key, not a fixed position,
  // so any subset of columns still gets the right colours and alignment.
  items.forEach((item, index) => {
    const row = index + 1
    const zebra = index % 2 === 1
    columns.forEach((column, col) => {
      let style = bodyStyle({
        zebra,
        align:
          column.key === 'id' || column.key === 'title' ? 'center' : 'left',
      })

      if (column.key === 'fullName') {
        style = bodyStyle({ zebra, bold: true })
      } else if (column.key === 'noOfPeople') {
        style = bodyStyle({ zebra, align: 'center', bold: true })
      } else if (column.key === 'status') {
        const statusStyle = STATUS_STYLES[item.status]
        style = bodyStyle({
          zebra: false,
          align: 'center',
          bold: true,
          fill: statusStyle.fill,
          color: statusStyle.color,
        })
      } else if (
        column.key === 'mobile1SendType' ||
        column.key === 'mobile2SendType'
      ) {
        const sendType =
          column.key === 'mobile1SendType'
            ? item.mobile1SendType
            : item.mobile2SendType
        const sendStyle = sendType ? SEND_TYPE_STYLES[sendType] : undefined
        style = bodyStyle({
          zebra: sendStyle ? false : zebra,
          align: 'center',
          bold: Boolean(sendStyle),
          ...(sendStyle && { fill: sendStyle.fill, color: sendStyle.color }),
        })
      } else if (column.key === 'id') {
        style = bodyStyle({ zebra, align: 'center', color: COLORS.muted })
      }

      styleCell(sheet, row, col, style)
    })
  })

  // Total row
  const totalRow = items.length + 1
  const totalPeople = items.reduce(
    (sum, item) => sum + (item.noOfPeople ?? 1),
    0,
  )
  const totalValues: Array<string | number> = new Array(columns.length).fill('')
  // Keep "TOTAL" visible in the first column that isn't a value-total column;
  // when only Full Name / No. of People are selected their totals still show.
  const labelCol = columns.findIndex(
    (column) => column.key !== 'fullName' && column.key !== 'noOfPeople',
  )
  if (labelCol >= 0) totalValues[labelCol] = 'TOTAL'
  if (fullNameCol >= 0) {
    totalValues[fullNameCol] = `${items.length} record${items.length === 1 ? '' : 's'}`
  }
  if (noOfPeopleCol >= 0) totalValues[noOfPeopleCol] = totalPeople

  totalValues.forEach((value, col) => {
    const address = XLSX.utils.encode_cell({ r: totalRow, c: col })
    sheet[address] = {
      t: typeof value === 'number' ? 'n' : 's',
      v: value,
    }
  })

  columns.forEach((column, col) => {
    styleCell(sheet, totalRow, col, {
      font: {
        bold: true,
        sz: 10,
        name: 'Calibri',
        color: { rgb: COLORS.headerBg },
      },
      fill: {
        patternType: 'solid',
        fgColor: { rgb: COLORS.totalBg },
      },
      alignment: {
        horizontal:
          column.key === 'id' || column.key === 'noOfPeople' ? 'center' : 'left',
        vertical: 'center',
      },
      border: {
        top: { style: 'medium', color: { rgb: COLORS.totalBorder } },
        bottom: { style: 'medium', color: { rgb: COLORS.totalBorder } },
        left: { style: 'thin', color: { rgb: COLORS.totalBorder } },
        right: { style: 'thin', color: { rgb: COLORS.totalBorder } },
      },
    })
  })

  sheet['!cols'] = computeColumnWidths(
    headers,
    dataRows,
    columns.map((column) => ({
      min: column.minWidth,
      max: column.maxWidth,
    })),
  ).map((wch) => ({ wch }))

  // Only header and total rows have a fixed height; data rows keep Excel's
  // automatic height so wrapped names/numbers are never clipped.
  sheet['!rows'] = []
  sheet['!rows'][headerRow] = { hpt: 32 }
  sheet['!rows'][totalRow] = { hpt: 22 }

  sheet['!autofilter'] = {
    ref: XLSX.utils.encode_range({
      s: { r: 0, c: 0 },
      e: { r: Math.max(items.length, 1), c: lastCol },
    }),
  }

  // Include the TOTAL row in the sheet bounds so Excel reads every cell.
  sheet['!ref'] = XLSX.utils.encode_range({
    s: { r: 0, c: 0 },
    e: { r: totalRow, c: lastCol },
  })

  return sheet
}

/** Extra context written into the Summary sheet to verify what was exported. */
export interface ExportMeta {
  /** Total records loaded on the dashboard before filtering. */
  totalAvailable?: number
  /** Human-readable list of active filters (empty = all records). */
  filters?: readonly string[]
  /** Column keys to include in the Records sheet (default: all columns). */
  columns?: readonly ExportColumnKey[]
  exportedAt?: Date
}

function buildSummarySheet(
  items: readonly PanelItem[],
  meta?: ExportMeta,
): XLSX.WorkSheet {
  const sheet: XLSX.WorkSheet = {}
  const lastCol = 2
  let row = 0

  const addSectionTitle = (title: string) => {
    sheet[XLSX.utils.encode_cell({ r: row, c: 0 })] = { t: 's', v: title }
    for (let col = 0; col <= lastCol; col += 1) {
      styleCell(sheet, row, col, {
        font: {
          bold: true,
          sz: 12,
          name: 'Calibri',
          color: { rgb: 'FFFFFFFF' },
        },
        fill: { patternType: 'solid', fgColor: { rgb: COLORS.sectionBg } },
        alignment: { horizontal: 'left', vertical: 'center' },
      })
    }
    sheet['!merges'] = [
      ...(sheet['!merges'] ?? []),
      { s: { r: row, c: 0 }, e: { r: row, c: lastCol } },
    ]
    if (!sheet['!rows']) sheet['!rows'] = []
    sheet['!rows']![row] = { hpt: 26 }
    row += 1
  }

  const addTableHeader = (labels: string[]) => {
    labels.forEach((label, col) => {
      sheet[XLSX.utils.encode_cell({ r: row, c: col })] = {
        t: 's',
        v: label,
      }
      styleCell(sheet, row, col, {
        font: {
          bold: true,
          sz: 10,
          name: 'Calibri',
          color: { rgb: COLORS.tableHeaderText },
        },
        fill: {
          patternType: 'solid',
          fgColor: { rgb: COLORS.tableHeaderBg },
        },
        alignment: {
          horizontal: col === 0 ? 'left' : 'center',
          vertical: 'center',
        },
        border: thinBorder(COLORS.border),
      })
    })
    if (!sheet['!rows']) sheet['!rows'] = []
    sheet['!rows']![row] = { hpt: 22 }
    row += 1
  }

  const addDataRow = (
    values: Array<string | number>,
    options: {
      zebra: boolean
      bold?: boolean
      align?: 'left' | 'center'
      fill?: string
      color?: string
    },
  ) => {
    values.forEach((value, col) => {
      sheet[XLSX.utils.encode_cell({ r: row, c: col })] = {
        t: typeof value === 'number' ? 'n' : 's',
        v: value,
      }
      styleCell(
        sheet,
        row,
        col,
        bodyStyle({
          zebra: options.zebra,
          bold: options.bold,
          align: col === 0 ? 'left' : (options.align ?? 'center'),
          ...(options.fill && { fill: options.fill }),
          ...(options.color && { color: options.color }),
        }),
      )
    })
    row += 1
  }

  const addTotalRow = (values: Array<string | number>) => {
    values.forEach((value, col) => {
      sheet[XLSX.utils.encode_cell({ r: row, c: col })] = {
        t: typeof value === 'number' ? 'n' : 's',
        v: value,
      }
      styleCell(sheet, row, col, {
        font: {
          bold: true,
          sz: 10,
          name: 'Calibri',
          color: { rgb: COLORS.headerBg },
        },
        fill: { patternType: 'solid', fgColor: { rgb: COLORS.totalBg } },
        alignment: {
          horizontal: col === 0 ? 'left' : 'center',
          vertical: 'center',
        },
        border: thinBorder(COLORS.totalBorder),
      })
    })
    row += 2 // blank row after the table
  }

  // --- Export details (makes it obvious which filters produced this file) ---
  const exportedAt = meta?.exportedAt ?? new Date()
  const dateLabel = exportedAt.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
  const selectedColumns = resolveColumns(meta?.columns)
  const columnsSummary =
    selectedColumns.length === EXPORT_COLUMNS.length
      ? `All columns (${EXPORT_COLUMNS.length})`
      : `${selectedColumns.length} of ${EXPORT_COLUMNS.length}: ${selectedColumns
          .map((column) => column.header)
          .join(', ')}`
  const detailRows: Array<[string, string]> = [
    ['Exported records', String(items.length)],
    ['Total available records', String(meta?.totalAvailable ?? items.length)],
    [
      'Applied filters',
      meta?.filters && meta.filters.length > 0
        ? meta.filters.join(' • ')
        : 'None (all records)',
    ],
    ['Exported columns', columnsSummary],
    ['Exported on', dateLabel],
  ]

  addSectionTitle('Export Details')
  addTableHeader(['Field', 'Value'])
  detailRows.forEach(([label, value], index) => {
    addDataRow([label, value, ''], {
      zebra: index % 2 === 1,
      bold: index === 0,
      align: 'left',
    })
  })
  row += 1 // blank spacer row before the summaries

  // --- By function ---
  const byFunction = new Map<string, { recps: number; people: number }>()
  for (const item of items) {
    const name = item.functionName?.trim() || 'No function set'
    const entry = byFunction.get(name) ?? { recps: 0, people: 0 }
    entry.recps += 1
    entry.people += item.noOfPeople ?? 1
    byFunction.set(name, entry)
  }
  const functionRows = [...byFunction.entries()].sort(
    (a, b) => b[1].people - a[1].people || a[0].localeCompare(b[0]),
  )
  const totalPeople = items.reduce(
    (sum, item) => sum + (item.noOfPeople ?? 1),
    0,
  )

  addSectionTitle('Summary by Function')
  addTableHeader(['Function', 'RECPs', 'People'])
  functionRows.forEach(([name, entry], index) => {
    addDataRow([name, entry.recps, entry.people], { zebra: index % 2 === 1 })
  })
  addTotalRow(['Total', items.length, totalPeople])

  // --- By status ---
  const statusCounts = Object.fromEntries(
    PANEL_STATUSES.map((status) => [status, { records: 0, people: 0 }]),
  ) as Record<PanelStatus, { records: number; people: number }>
  for (const item of items) {
    statusCounts[item.status].records += 1
    statusCounts[item.status].people += item.noOfPeople ?? 1
  }

  addSectionTitle('Summary by Status')
  addTableHeader(['Status', 'Records', 'People'])
  PANEL_STATUSES.forEach((status) => {
    const counts = statusCounts[status]
    const statusStyle = STATUS_STYLES[status]
    addDataRow([getPanelStatusLabel(status), counts.records, counts.people], {
      zebra: false,
      bold: true,
      fill: statusStyle.fill,
      color: statusStyle.color,
    })
  })
  addTotalRow(['Total', items.length, totalPeople])

  const longestLabel = Math.max(
    'Status'.length,
    ...detailRows.map(([label]) => label.length),
    ...functionRows.map(([name]) => name.length),
    ...PANEL_STATUSES.map((status) => status.length),
  )
  sheet['!cols'] = [
    { wch: Math.min(44, Math.max(22, longestLabel + 3)) },
    { wch: 30 },
    { wch: 14 },
  ]

  // Sheet bounds: aoa-based sheets need !ref for Excel to open all cells.
  const range = XLSX.utils.decode_range(
    `A1:${XLSX.utils.encode_col(lastCol)}${Math.max(row - 1, 1)}`,
  )
  sheet['!ref'] = XLSX.utils.encode_range(range)

  return sheet
}

/** Builds a styled .xlsx workbook from the given records and triggers a download. */
export function exportPanelsToExcel(
  items: readonly PanelItem[],
  fileName = 'panel-data.xlsx',
  meta?: ExportMeta,
): void {
  const workbook = XLSX.utils.book_new()
  const columns = resolveColumns(meta?.columns)
  XLSX.utils.book_append_sheet(
    workbook,
    buildRecordsSheet(items, columns),
    'Records',
  )
  XLSX.utils.book_append_sheet(
    workbook,
    buildSummarySheet(items, meta),
    'Summary',
  )
  XLSX.writeFile(workbook, fileName)
}

/**
 * File name that states the scope and row count, so an "all" export can never
 * be confused with a filtered one, e.g.
 * `panel-data-2026-12-22-filtered-invite-732.xlsx`.
 */
export function getExportFileName(
  scope: 'all' | 'filtered' = 'all',
  count?: number,
  slug?: string,
): string {
  const now = new Date()
  const pad = (value: number) => String(value).padStart(2, '0')
  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  const parts = ['panel-data', date, scope]
  if (scope === 'filtered' && slug) parts.push(slug)
  if (count !== undefined) parts.push(String(count))
  return `${parts.join('-')}.xlsx`
}
