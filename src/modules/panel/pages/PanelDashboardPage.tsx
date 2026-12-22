import {
  memo,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefCallback,
} from 'react'
import {
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  RotateCcw,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { STATUS_META } from '@/modules/panel/components/statusMeta'
import { usePanelBoard, useWindowVirtualList } from '@/modules/panel/hooks'
import {
  getPanelStatusLabel,
  type PanelItem,
  type SendType,
} from '@/modules/panel/types'
import {
  DEFAULT_EXPORT_COLUMNS,
  EXPORT_COLUMNS,
  exportPanelsToExcel,
  getExportFileName,
  type ExportColumnKey,
} from '@/modules/panel/utils/exportExcel'

/** Table rows-per-page choices. Export always includes every filtered record. */
const PAGE_SIZE_OPTIONS: ReadonlyArray<{ value: number | 'all'; label: string }> = [
  { value: 50, label: '50 rows' },
  { value: 100, label: '100 rows' },
  { value: 200, label: '200 rows' },
  { value: 500, label: '500 rows' },
  { value: 'all', label: 'All rows' },
]

const DEFAULT_PAGE_SIZE: number | 'all' = 200

/** Row height assumed before a row has been measured by the virtualizer. */
const ESTIMATED_ROW_HEIGHT_PX = 52

const SELECT_CLASS =
  'h-9 w-full appearance-none rounded-xl border border-input bg-background px-3 pr-8 text-xs text-foreground shadow-sm outline-none transition-[border-color,box-shadow] duration-200 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25'

type UiColumnKey =
  | 'name'
  | 'function'
  | 'mobile'
  | 'people'
  | 'status'
  | 'sendType'

interface UiColumn {
  key: UiColumnKey
  label: string
  /** Fluid grid track with minmax(0, ...) so nothing forces horizontal scroll. */
  track: string
  /** Export fields that matter for this table column. */
  sources: readonly ExportColumnKey[]
}

/**
 * Table columns are groups of the fine-grained export columns. A column is
 * shown only while at least one of its source fields is selected, so the
 * picker hides/unhides the same data in the UI and in the Excel export.
 */
const UI_COLUMNS: readonly UiColumn[] = [
  {
    key: 'name',
    label: 'Name',
    track: 'minmax(0,1.6fr)',
    sources: [
      'id',
      'title',
      'firstName',
      'lastName',
      'fullName',
      'inviteName',
      'reference',
    ],
  },
  {
    key: 'function',
    label: 'Function',
    track: 'minmax(0,1fr)',
    sources: ['function'],
  },
  {
    key: 'mobile',
    label: 'Mobile',
    track: 'minmax(0,1.2fr)',
    sources: ['mobile1', 'mobile2', 'mobile'],
  },
  {
    key: 'people',
    label: 'People',
    track: '64px',
    sources: ['noOfPeople'],
  },
  {
    key: 'status',
    label: 'Status',
    track: '116px',
    sources: ['status'],
  },
  {
    key: 'sendType',
    label: 'Send type',
    track: '88px',
    sources: ['mobile1SendType', 'mobile2SendType'],
  },
]

function visibleUiColumns(
  selected: readonly ExportColumnKey[],
): UiColumn[] {
  const selectedSet = new Set(selected)
  return UI_COLUMNS.filter((column) =>
    column.sources.some((source) => selectedSet.has(source)),
  )
}

/** Primary name + subline built only from the selected export fields. */
function namePartsFor(
  item: PanelItem,
  isSelected: (key: ExportColumnKey) => boolean,
): { displayName: string; subline: string } {
  const parts: string[] = []
  if (isSelected('title') && item.title) parts.push(item.title)

  const first = isSelected('firstName') ? item.firstName : ''
  const last = isSelected('lastName') ? item.lastName ?? '' : ''
  const selectedFirstLast = [first, last].filter(Boolean).join(' ')

  if (isSelected('fullName') && item.name) {
    parts.push(item.name)
  } else if (selectedFirstLast) {
    parts.push(selectedFirstLast)
  } else if (parts.length === 0) {
    if (isSelected('inviteName') && item.inviteName) {
      parts.push(item.inviteName)
    } else if (isSelected('reference') && item.ref) {
      parts.push(item.ref)
    } else if (isSelected('id')) {
      parts.push(`#${String(item.id)}`)
    }
  }

  const displayName = parts.join(' ')
  let subline = ''
  if (
    isSelected('inviteName') &&
    item.inviteName &&
    item.inviteName !== displayName &&
    item.inviteName !== item.name
  ) {
    subline = `RECP: ${item.inviteName}`
  } else if (isSelected('reference') && item.ref) {
    subline = `Ref: ${item.ref}`
  } else if (
    isSelected('id') &&
    displayName !== `#${String(item.id)}`
  ) {
    subline = `#${String(item.id)}`
  }

  return { displayName, subline }
}

/** Primary/secondary mobile numbers respecting the selected mobile fields. */
function mobilePartsFor(
  item: PanelItem,
  isSelected: (key: ExportColumnKey) => boolean,
): { primary: string | null; secondary: string | null } {
  let primary: string | null = null
  if (isSelected('mobile1') && item.mobile1) primary = item.mobile1
  else if (isSelected('mobile') && item.mobile) primary = item.mobile
  else if (isSelected('mobile2') && item.mobile2) primary = item.mobile2
  else if (isSelected('mobile1')) primary = item.mobile1 ?? null
  else if (isSelected('mobile')) primary = item.mobile ?? null
  else if (isSelected('mobile2')) primary = item.mobile2 ?? null

  const secondary =
    isSelected('mobile2') && item.mobile2 && item.mobile2 !== primary
      ? item.mobile2
      : null
  return { primary, secondary }
}

/**
 * Only RECP and Rejected records are shown on the dashboard and exported.
 * PTR / Pending records are never part of the download.
 */
const EXPORTABLE_STATUSES: ReadonlySet<PanelItem['status']> = new Set([
  'RECP',
  'Rejected',
])
const EXPORTABLE_STATUS_LABEL = 'RECP & Rejected'

/** Empty function names are grouped under the same label the dropdown shows. */
function functionLabel(item: PanelItem): string {
  return item.functionName?.trim() || 'No function set'
}

function filterByFunction(
  items: readonly PanelItem[],
  functionName: string,
): PanelItem[] {
  if (functionName === 'all') return [...items]
  return items.filter((item) => functionLabel(item) === functionName)
}

function formatSendType(value?: SendType): string {
  if (value === 'whatsapp') return 'WhatsApp'
  if (value === 'call') return 'Call'
  return '—'
}

interface DashboardRowProps {
  item: PanelItem
  rowKey: string
  /** Absolute top offset inside the virtualized table body, in pixels. */
  top: number
  selectedColumns: readonly ExportColumnKey[]
  uiColumnKeys: ReadonlySet<UiColumnKey>
  gridStyle: CSSProperties
  getRowRef: (key: string) => RefCallback<HTMLDivElement>
}

interface DashboardRowContentProps {
  item: PanelItem
  selectedColumns: readonly ExportColumnKey[]
  uiColumnKeys: ReadonlySet<UiColumnKey>
  gridStyle: CSSProperties
}

/**
 * Cell content of one dashboard row. Memoized separately from its positioned
 * wrapper: when rows above get measured their wrapper `top` shifts, but the
 * cell DOM of every unchanged row can be skipped.
 */
const DashboardRowContent = memo(function DashboardRowContent({
  item,
  selectedColumns,
  uiColumnKeys,
  gridStyle,
}: DashboardRowContentProps) {
  const isSelected = (key: ExportColumnKey) => selectedColumns.includes(key)
  const { displayName, subline } = namePartsFor(item, isSelected)
  const mobile = mobilePartsFor(item, isSelected)
  const showName = uiColumnKeys.has('name')
  const showFunction = uiColumnKeys.has('function')
  const showMobile = uiColumnKeys.has('mobile')
  const showPeople = uiColumnKeys.has('people')
  const showStatus = uiColumnKeys.has('status')
  const showSendType = uiColumnKeys.has('sendType')
  const sendType1 = isSelected('mobile1SendType')
    ? formatSendType(item.mobile1SendType)
    : null
  const sendType2 = isSelected('mobile2SendType')
    ? formatSendType(item.mobile2SendType)
    : null

  return (
    <>
      {/* Below sm: stacked card row, no horizontal scroll. */}
      <div className="px-4 py-2.5 sm:hidden">
        <div className="flex items-start justify-between gap-2">
          {showName && (
            <div className="min-w-0">
              {displayName && (
                <p className="truncate font-medium text-foreground">
                  {displayName}
                </p>
              )}
              {subline && (
                <p className="truncate text-[10px] text-muted-foreground">
                  {subline}
                </p>
              )}
            </div>
          )}
          {showStatus && (
            <Badge
              variant={STATUS_META[item.status].badge}
              className="ml-auto shrink-0"
            >
              {getPanelStatusLabel(item.status)}
            </Badge>
          )}
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
          {showFunction && (
            <span className="min-w-0 truncate font-medium text-foreground">
              {item.functionName?.trim() || '—'}
            </span>
          )}
          {showMobile && (
            <span className="tabular-nums text-foreground">
              {mobile.primary ?? '—'}
              {mobile.secondary ? `, ${mobile.secondary}` : ''}
            </span>
          )}
          {showPeople && (
            <span className="tabular-nums">
              {item.noOfPeople ?? 1}{' '}
              {(item.noOfPeople ?? 1) === 1 ? 'person' : 'people'}
            </span>
          )}
          {showSendType && (
            <span>
              {[sendType1, sendType2]
                .filter((value): value is string => Boolean(value))
                .join(' · ')}
            </span>
          )}
        </div>
      </div>

      {/* sm+: fluid table grid row. */}
      <div style={gridStyle} className="hidden items-center sm:grid">
        {showName && (
          <div role="cell" className="min-w-0 py-2 pl-4 pr-2 sm:pl-5">
            {displayName && (
              <p className="truncate font-medium text-foreground">
                {displayName}
              </p>
            )}
            {subline && (
              <p className="truncate text-[10px] text-muted-foreground">
                {subline}
              </p>
            )}
          </div>
        )}
        {showFunction && (
          <div
            role="cell"
            className="min-w-0 truncate px-3 py-2 text-foreground"
          >
            {item.functionName?.trim() || '—'}
          </div>
        )}
        {showMobile && (
          <div
            role="cell"
            className="min-w-0 px-3 py-2 tabular-nums text-foreground"
          >
            <p className="truncate">{mobile.primary ?? '—'}</p>
            {mobile.secondary && (
              <p className="truncate text-[10px] text-muted-foreground">
                {mobile.secondary}
              </p>
            )}
          </div>
        )}
        {showPeople && (
          <div
            role="cell"
            className="px-1 py-2 text-right tabular-nums font-semibold text-foreground"
          >
            {item.noOfPeople ?? 1}
          </div>
        )}
        {showStatus && (
          <div role="cell" className="min-w-0 px-2.5 py-2">
            <Badge
              variant={STATUS_META[item.status].badge}
              className="whitespace-nowrap"
            >
              {getPanelStatusLabel(item.status)}
            </Badge>
          </div>
        )}
        {showSendType && (
          <div
            role="cell"
            className="min-w-0 truncate py-2 pl-3 pr-4 text-muted-foreground sm:pr-5"
          >
            {sendType1 && (
              <span className={sendType2 ? 'block' : undefined}>
                {sendType1}
              </span>
            )}
            {sendType2 && (
              <span className={sendType1 ? 'block text-[10px]' : undefined}>
                {sendType2}
              </span>
            )}
          </div>
        )}
      </div>
    </>
  )
})

/**
 * One mounted virtual table row. Memoized so scrolling (which only changes
 * the rendered index range) does not re-render the rows that stay on screen.
 */
const DashboardRow = memo(function DashboardRow({
  item,
  rowKey,
  top,
  selectedColumns,
  uiColumnKeys,
  gridStyle,
  getRowRef,
}: DashboardRowProps) {
  return (
    <div
      ref={getRowRef(rowKey)}
      role="row"
      className="absolute inset-x-0 border-t border-border/50 transition-colors hover:bg-muted/30"
      style={{ top }}
    >
      <DashboardRowContent
        item={item}
        selectedColumns={selectedColumns}
        uiColumnKeys={uiColumnKeys}
        gridStyle={gridStyle}
      />
    </div>
  )
})

/** Separate dashboard screen: filter panel records by function and export to Excel. */
export function PanelDashboardPage({ onBack }: { onBack: () => void }) {
  const { items, isInitialLoading, isRefreshing, refresh } = usePanelBoard()
  const [functionName, setFunctionName] = useState('all')
  const [selectedColumns, setSelectedColumns] = useState<ExportColumnKey[]>(() => [
    ...DEFAULT_EXPORT_COLUMNS,
  ])
  const [pageSize, setPageSize] = useState<number | 'all'>(DEFAULT_PAGE_SIZE)
  const [page, setPage] = useState(1)
  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const stickyHeaderRef = useRef<HTMLDivElement>(null)
  const tableToolbarRef = useRef<HTMLDivElement>(null)
  const [stickyOffsets, setStickyOffsets] = useState({ header: 0, toolbar: 0 })

  const allColumnsSelected = selectedColumns.length === EXPORT_COLUMNS.length
  const columnsLabel =
    selectedColumns.length === 0
      ? 'No columns selected'
      : allColumnsSelected
        ? `All columns (${EXPORT_COLUMNS.length})`
        : `${selectedColumns.length} of ${EXPORT_COLUMNS.length} columns`

  const toggleColumn = (key: ExportColumnKey, checked: boolean) => {
    setSelectedColumns((current) => {
      const next = new Set(current)
      if (checked) next.add(key)
      else next.delete(key)
      // Always keep the canonical left-to-right export order.
      return EXPORT_COLUMNS.map((column) => column.key).filter((k) =>
        next.has(k),
      )
    })
  }

  // Table columns follow the same selection as the Excel export.
  const uiColumns = useMemo(
    () => visibleUiColumns(selectedColumns),
    [selectedColumns],
  )
  const uiColumnKeys = useMemo(
    () => new Set(uiColumns.map((column) => column.key)),
    [uiColumns],
  )
  const tableGridStyle = useMemo<CSSProperties>(
    () => ({
      gridTemplateColumns: uiColumns
        .map((column) => column.track)
        .join(' '),
    }),
    [uiColumns],
  )
  // Downloadable dataset: RECP + Rejected only. Everything on this screen
  // (dropdown options, stats, table and export) works from this base.
  const exportableItems = useMemo(
    () => items.filter((item) => EXPORTABLE_STATUSES.has(item.status)),
    [items],
  )

  const functionOptions = useMemo(() => {
    const names = new Set<string>()
    for (const item of exportableItems) {
      names.add(functionLabel(item))
    }
    return [...names].sort((a, b) => a.localeCompare(b))
  }, [exportableItems])

  const filtered = useMemo(
    () => filterByFunction(exportableItems, functionName),
    [exportableItems, functionName],
  )

  const scrollToTop = () => {
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'instant' })
  }

  // Any filter or page-size change goes back to the first page.
  const handleFunctionChange = (nextFunction: string) => {
    setFunctionName(nextFunction)
    setPage(1)
    scrollToTop()
  }

  const handlePageSizeChange = (nextPageSize: number | 'all') => {
    setPageSize(nextPageSize)
    setPage(1)
    scrollToTop()
  }

  // Paging also starts from the top of the new page.
  const handlePageChange = (nextPage: number) => {
    setPage(nextPage)
    scrollToTop()
  }

  // Keep the table toolbar and column header pinned directly under the
  // sticky dashboard controls, even when the filters wrap or a chip appears.
  useLayoutEffect(() => {
    const header = stickyHeaderRef.current
    const toolbar = tableToolbarRef.current
    if (!header || !toolbar) return
    const update = () => {
      const next = {
        header: header.offsetHeight,
        toolbar: toolbar.offsetHeight,
      }
      setStickyOffsets((previous) =>
        previous.header === next.header && previous.toolbar === next.toolbar
          ? previous
          : next,
      )
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(header)
    observer.observe(toolbar)
    return () => observer.disconnect()
  }, [])

  const pageCount =
    pageSize === 'all' ? 1 : Math.max(1, Math.ceil(filtered.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const startIndex =
    pageSize === 'all' ? 0 : (currentPage - 1) * pageSize
  const visibleRows = useMemo(
    () =>
      pageSize === 'all'
        ? filtered
        : filtered.slice(startIndex, startIndex + pageSize),
    [filtered, pageSize, startIndex],
  )
  const rangeStart = filtered.length === 0 ? 0 : startIndex + 1
  const rangeEnd = startIndex + visibleRows.length

  // Only rows near the viewport are mounted; without this, "All rows" or a
  // large page makes the dashboard hang. Same virtualization as PanelList.
  const rowKeys = useMemo(
    () => visibleRows.map((item) => String(item.id)),
    [visibleRows],
  )
  const { listRef, range, totalSize, offsetOf, getRowRef } =
    useWindowVirtualList<HTMLDivElement, HTMLDivElement>({
      keys: rowKeys,
      estimateSize: ESTIMATED_ROW_HEIGHT_PX,
      gap: 0,
      overscan: 200,
      scrollContainerRef,
    })
  const virtualRows = visibleRows.slice(range.start, range.end)

  const totalPeople = useMemo(
    () => filtered.reduce((sum, item) => sum + (item.noOfPeople ?? 1), 0),
    [filtered],
  )

  const activeFunctionCount = useMemo(
    () => new Set(filtered.map(functionLabel)).size,
    [filtered],
  )

  const hasActiveFilters = functionName !== 'all'

  const resetFilter = () => handleFunctionChange('all')

  const handleExport = () => {
    // Recompute from the latest exportable items + filter at click time so the
    // file can never lag behind what the dashboard is currently showing.
    const exportItems = filterByFunction(exportableItems, functionName)
    if (exportItems.length === 0) {
      toast.info(
        exportableItems.length === 0
          ? 'No RECP or Rejected records available to export'
          : 'No records match the current filter',
      )
      return
    }
    if (selectedColumns.length === 0) {
      toast.info('Select at least one column to export')
      return
    }
    const filterLabels = [
      `Status: ${EXPORTABLE_STATUS_LABEL}`,
      ...(hasActiveFilters ? [`Function: ${functionName}`] : []),
    ]
    const focusSlug = hasActiveFilters
      ? functionName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
      : ''
    const fileName = getExportFileName(
      hasActiveFilters ? 'filtered' : 'all',
      exportItems.length,
      focusSlug,
    )
    try {
      // Only RECP + Rejected records ever reach the workbook; with a function
      // filter -> only the matching subset.
      exportPanelsToExcel(exportItems, fileName, {
        totalAvailable: exportableItems.length,
        filters: filterLabels,
        columns: selectedColumns,
        exportedAt: new Date(),
      })
      const descriptionParts = [
        ...filterLabels,
        ...(allColumnsSelected
          ? []
          : [`${selectedColumns.length} of ${EXPORT_COLUMNS.length} columns`]),
      ]
      const recordLabel = `${exportItems.length} ${hasActiveFilters ? 'filtered ' : ''}record${exportItems.length === 1 ? '' : 's'}`
      toast.success(`Exported ${recordLabel} to ${fileName}`, {
        description: descriptionParts.join(' • '),
      })
    } catch {
      toast.error('Could not create the Excel file')
    }
  }

  return (
    <main className="relative h-dvh w-full overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-80 bg-[radial-gradient(60%_100%_at_50%_0%,hsl(var(--primary)/0.06),transparent_70%)]"
      />

      {/* One native scroll container for the whole dashboard so the wheel
          scrolls the table from anywhere (controls, margins, table, footer). */}
      <div
        ref={scrollContainerRef}
        className="relative h-full overflow-x-hidden overflow-y-auto overscroll-contain"
      >
        <div className="mx-auto w-full max-w-4xl px-4 pb-4 sm:px-6">
          {/* Dashboard controls stay pinned while the table rows scroll. */}
          <div
            ref={stickyHeaderRef}
            className="sticky top-0 z-20 -mx-4 bg-background px-4 pb-1 pt-4 sm:-mx-6 sm:px-6 sm:pt-6"
          >
            <header className="mb-3 flex animate-fade-down items-center gap-2 sm:mb-4">
              <button
                type="button"
                onClick={onBack}
                aria-label="Back to the panel board"
                className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl border border-border/70 bg-card/80 text-muted-foreground shadow-sm backdrop-blur transition-[color,background-color,border-color,translate,scale] duration-200 hover:-translate-y-px hover:border-border hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 active:scale-95"
              >
                <ArrowLeft className="size-4" aria-hidden="true" />
              </button>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  Panel board
                </p>
                <h1 className="truncate text-base font-semibold leading-tight text-foreground">
                  Dashboard &amp; export
                </h1>
              </div>
              <Button
                type="button"
                onClick={handleExport}
                disabled={
                  filtered.length === 0 ||
                  isInitialLoading ||
                  selectedColumns.length === 0
                }
                title={
                  selectedColumns.length === 0
                    ? 'Select at least one column to export'
                    : hasActiveFilters
                      ? 'Download only the filtered records'
                      : 'Download every record'
                }
                className="h-9 shrink-0 gap-1.5 rounded-xl px-3 text-xs"
              >
                <Download className="size-4" aria-hidden="true" />
                <span className="hidden sm:inline">
                  {hasActiveFilters ? 'Export filtered' : 'Export all'}
                </span>
                <span className="sm:hidden">Export</span>
                <span className="rounded-md bg-primary-foreground/15 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums">
                  {filtered.length}
                </span>
              </Button>
            </header>

            <div className="mb-3 grid animate-fade-down grid-cols-3 gap-2 sm:mb-4">
              <StatCard
                icon={Users}
                label="Records"
                value={filtered.length}
                hint={
                  hasActiveFilters
                    ? `of ${exportableItems.length} RECP & Rejected`
                    : 'RECP & Rejected only'
                }
              />
              <StatCard
                icon={Users}
                label="People"
                value={totalPeople}
                hint="sum of RECP size"
              />
              <StatCard
                icon={Users}
                label="Functions"
                value={activeFunctionCount}
                hint="in current view"
              />
            </div>

            <Card className="animate-fade-down overflow-hidden">
              <div className="space-y-3 px-4 py-4 sm:px-5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-foreground">Filters</p>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={resetFilter}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                    >
                      <RotateCcw className="size-3" aria-hidden="true" />
                      Reset all
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-2 sm:max-w-xs">
                  <FilterField label="Function" htmlFor="filter-function">
                    <select
                      id="filter-function"
                      value={functionName}
                      onChange={(event) => handleFunctionChange(event.target.value)}
                      className={SELECT_CLASS}
                    >
                      <option value="all">All functions</option>
                      {functionOptions.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </FilterField>
                </div>

                {hasActiveFilters && (
                  <div className="flex flex-wrap items-center gap-1.5 border-t border-border/60 pt-3">
                    <span className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                      Active
                    </span>
                    <span className="inline-flex max-w-full items-center gap-1 rounded-lg border border-border/70 bg-muted/50 py-1 pl-2 pr-1 text-[11px] text-foreground">
                      <span className="truncate">Function: {functionName}</span>
                      <button
                        type="button"
                        onClick={resetFilter}
                        aria-label={`Remove filter Function: ${functionName}`}
                        className="inline-flex size-4 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                      >
                        <X className="size-3" aria-hidden="true" />
                      </button>
                    </span>
                  </div>
                )}
              </div>
            </Card>
            {/* Soft fade so rows dissolve under the pinned controls. */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-full h-3 bg-gradient-to-b from-background to-transparent"
            />
          </div>

          <Card className="mt-3 animate-fade-down">
            <div
              ref={tableToolbarRef}
              style={{ top: stickyOffsets.header }}
              className="sticky z-10 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-t-2xl border-b border-border/60 bg-card px-4 py-3 sm:px-5"
            >
              <p className="min-w-0 text-xs text-muted-foreground">
                Showing{' '}
                <span className="font-semibold text-foreground">
                  {rangeStart}–{rangeEnd}
                </span>{' '}
                of{' '}
                <span className="font-semibold text-foreground">
                  {filtered.length}
                </span>{' '}
                matching record{filtered.length === 1 ? '' : 's'}
                {' · '}
                <span className="font-medium text-foreground">
                  {hasActiveFilters
                    ? 'Export uses filtered RECP & Rejected data'
                    : 'Export uses all RECP & Rejected data'}
                </span>
                {!allColumnsSelected && (
                  <>
                    {' · '}
                    <span className="font-medium text-foreground">
                      {selectedColumns.length} of {EXPORT_COLUMNS.length} columns
                    </span>
                  </>
                )}
              </p>
              <div className="flex shrink-0 items-center gap-1.5">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      id="export-columns-trigger"
                      type="button"
                      aria-label="Choose columns to export"
                      className={cn(
                        'inline-flex h-8 w-[150px] max-w-[50vw] items-center justify-between gap-1.5 rounded-lg border border-input bg-background px-2 pr-1.5 text-[11px] font-medium text-foreground shadow-sm outline-none transition-[border-color,box-shadow] duration-200 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25',
                        selectedColumns.length === 0 &&
                          'border-destructive/60 text-destructive',
                      )}
                    >
                      <span className="truncate">{columnsLabel}</span>
                      <ChevronDown
                        className="size-3.5 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="end"
                    className="max-h-72 w-56 overflow-y-auto"
                  >
                    <DropdownMenuItem
                      disabled={allColumnsSelected}
                      onSelect={() =>
                        setSelectedColumns([...DEFAULT_EXPORT_COLUMNS])
                      }
                    >
                      Select all
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      disabled={selectedColumns.length === 0}
                      onSelect={() => setSelectedColumns([])}
                    >
                      Clear all
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    {EXPORT_COLUMNS.map((column) => (
                      <DropdownMenuCheckboxItem
                        key={column.key}
                        checked={selectedColumns.includes(column.key)}
                        onCheckedChange={(checked) =>
                          toggleColumn(column.key, checked === true)
                        }
                        onSelect={(event) => event.preventDefault()}
                        className="py-1.5 text-xs"
                      >
                        {column.header}
                      </DropdownMenuCheckboxItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>

                <button
                  type="button"
                  onClick={() => void refresh()}
                  disabled={isRefreshing || isInitialLoading}
                  className="shrink-0 rounded-lg px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-50"
                >
                  {isRefreshing ? 'Refreshing…' : 'Reload data'}
                </button>
              </div>
            </div>

            {isInitialLoading ? (
              <div
                className="space-y-2 px-4 py-4 sm:px-5"
                aria-busy="true"
                aria-label="Loading records"
              >
                <div className="h-4 w-full animate-pulse rounded bg-muted" />
                <div className="h-4 w-5/6 animate-pulse rounded bg-muted" />
                <div className="h-4 w-2/3 animate-pulse rounded bg-muted" />
              </div>
            ) : filtered.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-muted-foreground sm:px-5">
                {exportableItems.length === 0
                  ? 'No RECP or Rejected records available to export.'
                  : 'No records match this filter. Try another function.'}
              </p>
            ) : uiColumns.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-muted-foreground sm:px-5">
                No columns selected. Choose at least one column to show and export.
              </p>
            ) : (
              <div
                role="table"
                aria-label="Filtered panel records"
                className="w-full text-xs"
              >
                <div
                  role="rowgroup"
                  style={{ top: stickyOffsets.header + stickyOffsets.toolbar }}
                  className="sticky z-10 hidden bg-card sm:block"
                >
                  <div
                    role="row"
                    style={tableGridStyle}
                    className="hidden items-center bg-muted/50 text-[10px] uppercase tracking-wide text-muted-foreground sm:grid"
                  >
                    {uiColumnKeys.has('name') && (
                      <div
                        role="columnheader"
                        className="min-w-0 py-2 pl-4 pr-2 font-medium sm:pl-5"
                      >
                        Name
                      </div>
                    )}
                    {uiColumnKeys.has('function') && (
                      <div
                        role="columnheader"
                        className="min-w-0 truncate px-3 py-2 font-medium"
                      >
                        Function
                      </div>
                    )}
                    {uiColumnKeys.has('mobile') && (
                      <div
                        role="columnheader"
                        className="min-w-0 truncate px-3 py-2 font-medium"
                      >
                        Mobile
                      </div>
                    )}
                    {uiColumnKeys.has('people') && (
                      <div
                        role="columnheader"
                        className="whitespace-nowrap px-1 py-2 text-right font-medium"
                      >
                        People
                      </div>
                    )}
                    {uiColumnKeys.has('status') && (
                      <div
                        role="columnheader"
                        className="whitespace-nowrap px-2.5 py-2 font-medium"
                      >
                        Status
                      </div>
                    )}
                    {uiColumnKeys.has('sendType') && (
                      <div
                        role="columnheader"
                        className="min-w-0 truncate py-2 pl-3 pr-4 font-medium sm:pr-5"
                      >
                        Send type
                      </div>
                    )}
                  </div>
                </div>

                <div
                  ref={listRef}
                  role="rowgroup"
                  aria-label="Records"
                  className="relative"
                  style={{ height: totalSize }}
                >
                  {virtualRows.map((item, offset) => {
                    const index = range.start + offset
                    const key = rowKeys[index] as string
                    return (
                      <DashboardRow
                        key={key}
                        rowKey={key}
                        item={item}
                        top={offsetOf(index)}
                        selectedColumns={selectedColumns}
                        uiColumnKeys={uiColumnKeys}
                        gridStyle={tableGridStyle}
                        getRowRef={getRowRef}
                      />
                    )
                  })}
                </div>
              </div>
            )}

            {filtered.length > 0 && (
              <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-2 rounded-b-2xl border-t border-border/60 bg-card px-4 py-2.5 sm:px-5">
                <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <span>Rows per page</span>
                  <select
                    value={String(pageSize)}
                    onChange={(event) => {
                      const value = event.target.value
                      handlePageSizeChange(
                        value === 'all' ? 'all' : Number(value),
                      )
                    }}
                    aria-label="Rows per page"
                    className="h-8 appearance-none rounded-lg border border-input bg-background px-2 pr-6 text-[11px] font-medium text-foreground shadow-sm outline-none transition-[border-color,box-shadow] duration-200 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25"
                  >
                    {PAGE_SIZE_OPTIONS.map((option) => (
                      <option key={String(option.value)} value={String(option.value)}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  {pageSize === 'all' && filtered.length > 500 && (
                    <span className="hidden text-[10px] text-muted-foreground sm:inline">
                      (virtualized — only visible rows are rendered)
                    </span>
                  )}
                </label>

                {pageSize !== 'all' && pageCount > 1 && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                    handlePageChange(Math.max(1, currentPage - 1))
                  }
                      disabled={currentPage <= 1}
                      aria-label="Previous page"
                      className="inline-flex size-8 items-center justify-center rounded-lg border border-border/70 bg-card text-muted-foreground shadow-sm transition-[color,background-color,border-color,scale] duration-200 hover:border-border hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 active:scale-95 disabled:pointer-events-none disabled:opacity-40"
                    >
                      <ChevronLeft className="size-4" aria-hidden="true" />
                    </button>
                    <span className="min-w-20 text-center text-[11px] tabular-nums text-muted-foreground">
                      Page{' '}
                      <span className="font-semibold text-foreground">
                        {currentPage}
                      </span>{' '}
                      of {pageCount}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handlePageChange(Math.min(pageCount, currentPage + 1))
                      }
                      disabled={currentPage >= pageCount}
                      aria-label="Next page"
                      className="inline-flex size-8 items-center justify-center rounded-lg border border-border/70 bg-card text-muted-foreground shadow-sm transition-[color,background-color,border-color,scale] duration-200 hover:border-border hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 active:scale-95 disabled:pointer-events-none disabled:opacity-40"
                    >
                      <ChevronRight className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
            )}
          </Card>
        </div>
      </div>
    </main>
  )
}

function FilterField({
  label,
  htmlFor,
  children,
}: {
  label: string
  htmlFor: string
  children: ReactNode
}) {
  return (
    <div className="min-w-0">
      <label
        htmlFor={htmlFor}
        className="mb-1 block text-[10px] font-medium uppercase tracking-wide text-muted-foreground"
      >
        {label}
      </label>
      {children}
    </div>
  )
}

function StatCard({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: LucideIcon
  label: string
  value: number
  hint: string
}) {
  return (
    <div className="rounded-2xl border border-border/70 bg-card px-3 py-2.5 shadow-sm">
      <div className="flex items-center gap-1.5 text-muted-foreground">
        <Icon className="size-3.5" aria-hidden="true" />
        <span className="text-[10px] font-medium uppercase tracking-wide">
          {label}
        </span>
      </div>
      <p className="mt-1 text-lg font-semibold leading-none tabular-nums text-foreground">
        {value}
      </p>
      <p className="mt-1 truncate text-[10px] text-muted-foreground">{hint}</p>
    </div>
  )
}
