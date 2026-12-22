import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefCallback,
  type RefObject,
} from 'react'

interface VirtualLayout {
  offsets: number[]
  totalSize: number
}

export interface VirtualRange {
  /** First rendered row index (inclusive). */
  start: number
  /** Last rendered row index (exclusive). */
  end: number
}

export interface UseWindowVirtualListOptions {
  /** Stable id per row, in display order. */
  keys: readonly string[]
  /** Row height assumed before a row has been measured. */
  estimateSize: number
  /** Vertical gap between rows in pixels. */
  gap: number
  /** Extra pixels rendered above and below the viewport. */
  overscan?: number
  /**
   * Scrollable element that owns the list's scrolling. When omitted, the
   * window is used (page-level scrolling).
   */
  scrollContainerRef?: RefObject<HTMLElement | null>
}

export interface UseWindowVirtualListResult<
  TList extends HTMLElement = HTMLUListElement,
  TRow extends HTMLElement = HTMLLIElement,
> {
  /** Attach to the positioned list container (`<ul>`, `<div>`, ...). */
  listRef: RefObject<TList | null>
  /** Index slice of `keys` that should be rendered right now. */
  range: VirtualRange
  /** Height of the list container, including off-screen rows. */
  totalSize: number
  /** Top offset (px) for the row at `index` inside the list container. */
  offsetOf: (index: number) => number
  /** Stable ref callback for the row element of `key` (used to measure it). */
  getRowRef: (key: string) => RefCallback<TRow>
}

const DEFAULT_OVERSCAN_PX = 400
const MEASURE_EPSILON_PX = 0.5

function buildLayout(
  keys: readonly string[],
  sizes: ReadonlyMap<string, number>,
  estimateSize: number,
  gap: number,
): VirtualLayout {
  const offsets = new Array<number>(keys.length)
  let cursor = 0
  for (let index = 0; index < keys.length; index += 1) {
    offsets[index] = cursor
    const key = keys[index] as string
    cursor += (sizes.get(key) ?? estimateSize) + gap
  }
  return {
    offsets,
    totalSize: keys.length > 0 ? cursor - gap : 0,
  }
}

/** Distance from the scroll container's top edge to the list's top edge. */
function measureListOffset(
  element: HTMLElement,
  container: HTMLElement,
): number {
  return (
    element.getBoundingClientRect().top -
    container.getBoundingClientRect().top +
    container.scrollTop
  )
}

/** Index of the first offset strictly greater than `value`. */
function upperBound(offsets: readonly number[], value: number): number {
  let low = 0
  let high = offsets.length
  while (low < high) {
    const mid = (low + high) >> 1
    if ((offsets[mid] as number) <= value) low = mid + 1
    else high = mid
  }
  return low
}

function computeRange(
  layout: VirtualLayout,
  listTop: number,
  viewportHeight: number,
  overscan: number,
): VirtualRange {
  const count = layout.offsets.length
  if (count === 0) return { start: 0, end: 0 }

  // Viewport bounds translated into list-content coordinates.
  const viewTop = -overscan - listTop
  const viewBottom = viewportHeight + overscan - listTop

  const start = Math.min(
    count - 1,
    Math.max(0, upperBound(layout.offsets, viewTop) - 1),
  )
  let end = start
  while (end < count && (layout.offsets[end] as number) < viewBottom) end += 1
  if (end <= start) end = Math.min(count, start + 1)
  return { start, end }
}

/**
 * Lightweight virtualizer for a single vertical list whose rows have
 * variable height (e.g. cards with wrapped phone numbers). It follows the
 * window scroll by default, or a dedicated scroll container when
 * `scrollContainerRef` is provided.
 *
 * Only the rows near the viewport are mounted; off-screen space is kept by
 * giving the list container the total height. Row heights are measured with
 * a ResizeObserver and cached by key, so scrolling never re-measures or
 * re-renders more than the visible window.
 */
export function useWindowVirtualList<
  TList extends HTMLElement = HTMLUListElement,
  TRow extends HTMLElement = HTMLLIElement,
>({
  keys,
  estimateSize,
  gap,
  overscan = DEFAULT_OVERSCAN_PX,
  scrollContainerRef,
}: UseWindowVirtualListOptions): UseWindowVirtualListResult<TList, TRow> {
  const listRef = useRef<TList>(null)
  const [sizes, setSizes] = useState<ReadonlyMap<string, number>>(
    () => new Map(),
  )

  const layout = useMemo(
    () => buildLayout(keys, sizes, estimateSize, gap),
    [keys, sizes, estimateSize, gap],
  )

  const [range, setRange] = useState<VirtualRange>({ start: 0, end: 0 })
  const rangeRef = useRef(range)
  const listOffsetRef = useRef(0)

  const updateRange = useCallback(() => {
    const element = listRef.current
    if (!element) return
    const scrollContainer = scrollContainerRef?.current ?? null
    let listTop: number
    let viewportHeight: number
    if (scrollContainer) {
      // Container mode: read only the scroll position and cached list offset
      // so scrolling never forces a layout flush.
      listTop = listOffsetRef.current - scrollContainer.scrollTop
      viewportHeight = scrollContainer.clientHeight
    } else {
      listTop = element.getBoundingClientRect().top
      viewportHeight = window.innerHeight
    }
    const next = computeRange(layout, listTop, viewportHeight, overscan)
    const previous = rangeRef.current
    if (next.start === previous.start && next.end === previous.end) return
    rangeRef.current = next
    setRange(next)
  }, [layout, overscan, scrollContainerRef])

  const updateRangeRef = useRef(updateRange)

  // Scroll and resize: rAF-throttled passive listener. Attached once per
  // scroll target so row measurements never tear down and recreate it.
  useEffect(() => {
    let frame = 0
    const schedule = () => {
      if (frame !== 0) return
      frame = window.requestAnimationFrame(() => {
        frame = 0
        updateRangeRef.current()
      })
    }
    const scrollContainer = scrollContainerRef?.current ?? null
    if (scrollContainer) {
      scrollContainer.addEventListener('scroll', schedule, { passive: true })
    } else {
      window.addEventListener('scroll', schedule, { passive: true })
    }
    window.addEventListener('resize', schedule)

    // Container-mode heights can change without a window resize (e.g. the
    // dynamic viewport or the layout above the list changing).
    let containerObserver: ResizeObserver | null = null
    if (scrollContainer) {
      containerObserver = new ResizeObserver(schedule)
      containerObserver.observe(scrollContainer)
    }

    return () => {
      if (frame !== 0) window.cancelAnimationFrame(frame)
      if (scrollContainer) {
        scrollContainer.removeEventListener('scroll', schedule)
      } else {
        window.removeEventListener('scroll', schedule)
      }
      window.removeEventListener('resize', schedule)
      containerObserver?.disconnect()
    }
  }, [scrollContainerRef])

  // Row measurement.
  const observerRef = useRef<ResizeObserver | null>(null)
  const nodeToKeyRef = useRef(new Map<Element, string>())
  const keyToNodeRef = useRef(new Map<string, TRow>())
  const rowRefCacheRef = useRef(new Map<string, RefCallback<TRow>>())

  useEffect(() => {
    const observer = new ResizeObserver((entries) => {
      const updates: Array<[string, number]> = []
      for (const entry of entries) {
        const key = nodeToKeyRef.current.get(entry.target)
        if (key === undefined) continue
        const height =
          entry.borderBoxSize?.[0]?.blockSize ??
          entry.target.getBoundingClientRect().height
        if (height > 0) updates.push([key, height])
      }
      if (updates.length === 0) return

      setSizes((previous) => {
        let next: Map<string, number> | null = null
        for (const [key, height] of updates) {
          const old = previous.get(key)
          if (
            old !== undefined &&
            Math.abs(old - height) <= MEASURE_EPSILON_PX
          ) {
            continue
          }
          if (!next) next = new Map(previous)
          next.set(key, height)
        }
        return next ?? previous
      })
    })
    observerRef.current = observer
    for (const node of nodeToKeyRef.current.keys()) observer.observe(node)
    return () => {
      observer.disconnect()
      observerRef.current = null
    }
  }, [])

  const getRowRef = useCallback((key: string): RefCallback<TRow> => {
    const cached = rowRefCacheRef.current.get(key)
    if (cached) return cached

    const callback: RefCallback<TRow> = (node) => {
      const previous = keyToNodeRef.current.get(key)
      if (previous && previous !== node) {
        observerRef.current?.unobserve(previous)
        nodeToKeyRef.current.delete(previous)
        keyToNodeRef.current.delete(key)
      }
      if (node) {
        keyToNodeRef.current.set(key, node)
        nodeToKeyRef.current.set(node, key)
        observerRef.current?.observe(node)
      }
    }
    rowRefCacheRef.current.set(key, callback)
    return callback
  }, [])

  // Drop cached refs and sizes for rows that left the list.
  useEffect(() => {
    const alive = new Set(keys)
    for (const [key, node] of keyToNodeRef.current) {
      if (alive.has(key)) continue
      observerRef.current?.unobserve(node)
      nodeToKeyRef.current.delete(node)
      keyToNodeRef.current.delete(key)
    }
    for (const key of [...rowRefCacheRef.current.keys()]) {
      if (!alive.has(key)) rowRefCacheRef.current.delete(key)
    }
    // Cached sizes are kept on purpose: a card that moves out and comes
    // back reuses its old height until the ResizeObserver re-measures it.
  }, [keys])

  // Refresh cached geometry and the visible range after every render, before
  // the browser paints. When row heights above the viewport are measured for
  // the first time, adjust the scroll position so the visible rows stay
  // anchored instead of jumping as estimated heights settle.
  const previousLayoutRef = useRef<VirtualLayout | null>(null)
  const previousKeysRef = useRef<readonly string[] | null>(null)
  useLayoutEffect(() => {
    updateRangeRef.current = updateRange

    const element = listRef.current
    const scrollContainer = scrollContainerRef?.current ?? null
    if (element && scrollContainer) {
      listOffsetRef.current = measureListOffset(element, scrollContainer)
      const previousLayout = previousLayoutRef.current
      const sameKeys = previousKeysRef.current === keys
      if (
        previousLayout &&
        previousLayout !== layout &&
        sameKeys &&
        scrollContainer.scrollTop > 0 &&
        previousLayout.offsets.length === layout.offsets.length
      ) {
        const offsetInList = scrollContainer.scrollTop - listOffsetRef.current
        if (offsetInList > 0) {
          const index = Math.min(
            layout.offsets.length - 1,
            Math.max(0, upperBound(previousLayout.offsets, offsetInList) - 1),
          )
          const delta =
            (layout.offsets[index] as number) -
            (previousLayout.offsets[index] as number)
          if (Number.isFinite(delta) && delta !== 0) {
            scrollContainer.scrollTo({
              top: scrollContainer.scrollTop + delta,
              behavior: 'instant',
            })
          }
        }
      }
    }
    previousLayoutRef.current = layout
    previousKeysRef.current = keys

    updateRange()
  })

  const offsetOf = useCallback(
    (index: number) => layout.offsets[index] ?? 0,
    [layout],
  )

  return {
    listRef,
    range,
    totalSize: layout.totalSize,
    offsetOf,
    getRowRef,
  }
}
