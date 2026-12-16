import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react'
import { cn } from '@/lib/utils'
import type { PanelStatus, SwipeDirection } from '@/modules/panel/types'
import { STATUS_META } from './statusMeta'

type SwipeTrigger = (direction: SwipeDirection) => void

interface SwipeableCardProps {
  /** Status the card moves to on a left swipe (null disables left swipe). */
  leftTarget: PanelStatus | null
  /** Status the card moves to on a right swipe (null disables right swipe). */
  rightTarget: PanelStatus | null
  onSwipe: (direction: SwipeDirection) => void
  /** Accessible name for the card. */
  ariaLabel: string
  disabled?: boolean
  className?: string
  style?: CSSProperties
  /** Card content, or a render prop that receives the swipe trigger. */
  children: ReactNode | ((swipe: SwipeTrigger) => ReactNode)
}

const EXIT_DURATION_MS = 240
const MAX_EXIT_DISTANCE = 600
const DRAG_ROTATION = 0.022
const EXIT_ROTATION = 12

const INTERACTIVE_SELECTOR =
  'button, a, input, textarea, select, [data-no-swipe]'

/**
 * Pointer-driven horizontal swipe wrapper (touch, mouse and pen).
 * Vertical gestures are left to the browser so the page keeps scrolling.
 * Arrow keys and the render-prop trigger reuse the same exit animation.
 *
 * After a swipe commits, the card stays hidden at its exit position until
 * the parent removes it from the current list.
 */
export function SwipeableCard({
  leftTarget,
  rightTarget,
  onSwipe,
  ariaLabel,
  disabled = false,
  className,
  style,
  children,
}: SwipeableCardProps) {
  const [dragX, setDragX] = useState(0)
  const [dragging, setDragging] = useState(false)
  const [exiting, setExiting] = useState<SwipeDirection | null>(null)
  const [cardWidth, setCardWidth] = useState(320)

  const cardRef = useRef<HTMLDivElement>(null)
  const pointerIdRef = useRef<number | null>(null)
  const startRef = useRef({ x: 0, y: 0 })
  const trackRef = useRef({ x: 0, time: 0, velocity: 0 })
  const axisRef = useRef<'x' | 'y' | null>(null)
  const widthRef = useRef(320)
  const onSwipeRef = useRef(onSwipe)

  useEffect(() => {
    onSwipeRef.current = onSwipe
  }, [onSwipe])

  // Commit the swipe once the exit animation has played.
  useEffect(() => {
    if (exiting === null) return
    pointerIdRef.current = null
    const timer = window.setTimeout(() => {
      onSwipeRef.current(exiting)
    }, EXIT_DURATION_MS)
    return () => window.clearTimeout(timer)
  }, [exiting])

  const targetFor = useCallback(
    (direction: SwipeDirection) =>
      direction === 'right' ? rightTarget : leftTarget,
    [leftTarget, rightTarget],
  )

  const startExit = useCallback(
    (direction: SwipeDirection) => {
      if (disabled || exiting) return
      if (!targetFor(direction)) return
      setDragging(false)
      setExiting(direction)
    },
    [disabled, exiting, targetFor],
  )

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (disabled || exiting) return
    if (event.pointerType === 'mouse' && event.button !== 0) return
    // Let buttons and other controls handle their own clicks.
    if (
      event.target instanceof Element &&
      event.target.closest(INTERACTIVE_SELECTOR)
    ) {
      return
    }
    pointerIdRef.current = event.pointerId
    startRef.current = { x: event.clientX, y: event.clientY }
    trackRef.current = {
      x: event.clientX,
      time: performance.now(),
      velocity: 0,
    }
    axisRef.current = null
    const width = cardRef.current?.offsetWidth ?? 320
    widthRef.current = width
    setCardWidth(width)
  }

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== event.pointerId) return
    if (disabled || exiting) return

    const dx = event.clientX - startRef.current.x
    const dy = event.clientY - startRef.current.y

    if (axisRef.current === null) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return
      axisRef.current = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
      if (axisRef.current === 'y') {
        // Let the page scroll; stop tracking this gesture.
        pointerIdRef.current = null
        return
      }
      setDragging(true)
      try {
        event.currentTarget.setPointerCapture(event.pointerId)
      } catch {
        // Capture can fail if the pointer is already gone; dragging still works.
      }
    }

    if (axisRef.current !== 'x') return

    const now = performance.now()
    const elapsed = Math.max(1, now - trackRef.current.time)
    trackRef.current = {
      x: event.clientX,
      time: now,
      velocity: (event.clientX - trackRef.current.x) / elapsed,
    }
    setDragX(dx)
  }

  const finishGesture = (
    event: PointerEvent<HTMLDivElement>,
    cancelled: boolean,
  ) => {
    if (pointerIdRef.current !== event.pointerId) return
    pointerIdRef.current = null

    if (axisRef.current !== 'x' || cancelled) {
      axisRef.current = null
      setDragging(false)
      setDragX(0)
      return
    }
    axisRef.current = null
    setDragging(false)

    const dx = event.clientX - startRef.current.x
    const distance = Math.abs(dx)
    const threshold = getThreshold(widthRef.current)
    const velocity = trackRef.current.velocity
    const direction: SwipeDirection = dx > 0 ? 'right' : 'left'
    const isFlick = distance >= 28 && Math.abs(velocity) >= 0.5
    const passedThreshold = distance >= threshold

    if ((passedThreshold || isFlick) && targetFor(direction)) {
      startExit(direction)
      return
    }
    setDragX(0)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (disabled || exiting) return
    if (event.key === 'ArrowRight' && rightTarget) {
      event.preventDefault()
      startExit('right')
    } else if (event.key === 'ArrowLeft' && leftTarget) {
      event.preventDefault()
      startExit('left')
    }
  }

  const threshold = getThreshold(cardWidth)
  const activeDirection: SwipeDirection | null =
    exiting ?? (dragX > 0 ? 'right' : dragX < 0 ? 'left' : null)
  const activeTarget = activeDirection ? targetFor(activeDirection) : null
  const armed = exiting !== null || Math.abs(dragX) >= threshold
  const overlayOpacity =
    exiting !== null ? 1 : Math.min(1, Math.abs(dragX) / (threshold * 0.55))
  const activeMeta = activeTarget ? STATUS_META[activeTarget] : null

  const exitDistance = Math.min(cardWidth + 80, MAX_EXIT_DISTANCE)
  const offset =
    exiting === null
      ? dragX
      : exiting === 'right'
        ? exitDistance
        : -exitDistance
  const rotation =
    exiting === null
      ? clamp(dragX * DRAG_ROTATION, -10, 10)
      : exiting === 'right'
        ? EXIT_ROTATION
        : -EXIT_ROTATION
  const scale = exiting !== null ? 0.97 : dragging ? 1.012 : 1
  const transform = `translate3d(${offset}px, 0, 0) rotate(${rotation}deg) scale(${scale})`

  const transition = dragging
    ? 'none'
    : exiting !== null
      ? `transform ${EXIT_DURATION_MS}ms cubic-bezier(0.45, 0.05, 0.55, 0.95), opacity 160ms ease ${EXIT_DURATION_MS - 70}ms`
      : dragX !== 0
        ? 'transform 340ms cubic-bezier(0.34, 1.45, 0.64, 1), opacity 180ms ease'
        : 'transform 200ms ease-out, opacity 180ms ease'

  const content =
    typeof children === 'function' ? children(startExit) : children

  return (
    <li
      className={cn(
        'relative list-none overflow-hidden rounded-2xl',
        className,
      )}
      style={style}
    >
      {/* Action layer revealed behind the card */}
      {activeMeta && activeDirection && (() => {
        const Icon = activeMeta.icon
        return (
          <div
            aria-hidden="true"
            className={cn(
              'absolute inset-0 flex items-center rounded-2xl border-2 px-5 transition-opacity duration-150',
              activeDirection === 'right' ? 'justify-start' : 'justify-end',
              activeMeta.swipePanel,
            )}
            style={{ opacity: overlayOpacity }}
          >
            <span
              className={cn(
                'flex items-center gap-2 text-sm font-semibold transition-transform duration-200 ease-out',
                activeMeta.swipeLabel,
                armed ? 'scale-110' : 'scale-95',
              )}
            >
              <Icon className="size-4.5" aria-hidden="true" />
              {activeTarget}
            </span>
          </div>
        )
      })()}

      <div
        ref={cardRef}
        role="group"
        tabIndex={disabled || exiting !== null ? -1 : 0}
        aria-label={`${ariaLabel}. Use left and right arrow keys to change status.`}
        aria-disabled={disabled || exiting !== null}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(event) => finishGesture(event, false)}
        onPointerCancel={(event) => finishGesture(event, true)}
        onKeyDown={handleKeyDown}
        onDragStart={(event) => event.preventDefault()}
        className={cn(
          'relative z-10 touch-pan-y rounded-2xl outline-none select-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
          dragging ? 'cursor-grabbing' : 'cursor-grab',
          (disabled || exiting !== null) && 'pointer-events-none cursor-default',
        )}
        style={{
          transform,
          opacity: exiting !== null ? 0 : 1,
          transition,
          willChange: dragging || exiting !== null ? 'transform, opacity' : undefined,
        }}
      >
        {content}
      </div>
    </li>
  )
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function getThreshold(width: number): number {
  return Math.max(64, Math.min(110, width * 0.25))
}
