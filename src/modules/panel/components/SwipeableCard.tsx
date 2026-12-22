import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type RefCallback,
  type RefObject,
} from 'react'
import { cn } from '@/lib/utils'
import {
  getPanelStatusLabel,
  type PanelStatus,
  type SwipeDirection,
} from '@/modules/panel/types'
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
  /** Ref to the list row element (used by the virtualizer to measure it). */
  rowRef?: RefCallback<HTMLLIElement>
  /** Card content, or a render prop that receives the swipe trigger. */
  children: ReactNode | ((swipe: SwipeTrigger) => ReactNode)
}

const EXIT_DURATION_MS = 240
const MAX_EXIT_DISTANCE = 600
const DRAG_ROTATION = 0.022
const EXIT_ROTATION = 12
const SETTLE_TRANSITION =
  'transform 340ms cubic-bezier(0.34, 1.45, 0.64, 1), opacity 180ms ease'
const IDLE_TRANSITION = 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)'

const INTERACTIVE_SELECTOR =
  'button, a, input, textarea, select, [data-no-swipe]'

/**
 * Pointer-driven horizontal swipe wrapper (touch, mouse and pen).
 * Vertical gestures are left to the browser so the page keeps scrolling.
 * Arrow keys and the render-prop trigger reuse the same exit animation.
 *
 * Drag transforms are written straight to the DOM inside pointermove so
 * dragging never triggers a React re-render; state only changes when a
 * gesture starts (cursor) or the card commits an exit.
 */
export function SwipeableCard({
  leftTarget,
  rightTarget,
  onSwipe,
  ariaLabel,
  disabled = false,
  className,
  style,
  rowRef,
  children,
}: SwipeableCardProps) {
  const [dragging, setDragging] = useState(false)
  const [exiting, setExiting] = useState<SwipeDirection | null>(null)

  const cardRef = useRef<HTMLDivElement>(null)
  const rightOverlayRef = useRef<HTMLDivElement>(null)
  const leftOverlayRef = useRef<HTMLDivElement>(null)
  const rightLabelRef = useRef<HTMLSpanElement>(null)
  const leftLabelRef = useRef<HTMLSpanElement>(null)
  const pointerIdRef = useRef<number | null>(null)
  const startRef = useRef({ x: 0, y: 0 })
  const trackRef = useRef({ x: 0, time: 0, velocity: 0 })
  const axisRef = useRef<'x' | 'y' | null>(null)
  const widthRef = useRef(320)
  const onSwipeRef = useRef(onSwipe)

  useEffect(() => {
    onSwipeRef.current = onSwipe
  }, [onSwipe])

  const targetFor = useCallback(
    (direction: SwipeDirection) =>
      direction === 'right' ? rightTarget : leftTarget,
    [leftTarget, rightTarget],
  )

  const showOverlay = useCallback(
    (direction: SwipeDirection, opacity: number, instant: boolean) => {
      const overlay =
        direction === 'right' ? rightOverlayRef.current : leftOverlayRef.current
      const other =
        direction === 'right' ? leftOverlayRef.current : rightOverlayRef.current
      if (other) {
        other.style.transition = 'opacity 120ms ease'
        other.style.opacity = '0'
      }
      if (!overlay) return
      overlay.style.transition = instant ? 'none' : 'opacity 120ms ease'
      overlay.style.opacity = String(opacity)
    },
    [],
  )

  const setLabelArmed = useCallback(
    (direction: SwipeDirection, armed: boolean) => {
      const label =
        direction === 'right' ? rightLabelRef.current : leftLabelRef.current
      if (label) label.style.transform = armed ? 'scale(1.1)' : 'scale(0.95)'
    },
    [],
  )

  const hideOverlays = useCallback((instant: boolean) => {
    for (const overlay of [leftOverlayRef.current, rightOverlayRef.current]) {
      if (!overlay) continue
      overlay.style.transition = instant ? 'none' : 'opacity 160ms ease'
      overlay.style.opacity = '0'
    }
  }, [])

  const settleCard = useCallback(
    (instant: boolean) => {
      const card = cardRef.current
      if (card) {
        card.style.transition = instant ? 'none' : SETTLE_TRANSITION
        card.style.transform = 'translate3d(0, 0, 0) rotate(0deg) scale(1)'
      }
      hideOverlays(instant)
    },
    [hideOverlays],
  )

  // Animate the card out and commit the swipe once the exit has played.
  useEffect(() => {
    if (exiting === null) return
    pointerIdRef.current = null
    const card = cardRef.current
    const width = widthRef.current
    const exitDistance = Math.min(width + 80, MAX_EXIT_DISTANCE)
    const offset = exiting === 'right' ? exitDistance : -exitDistance
    const rotation = exiting === 'right' ? EXIT_ROTATION : -EXIT_ROTATION

    if (card) {
      if (!card.style.transform) {
        // Exited from a button/keyboard (not mid-drag): establish the resting
        // position first so the transition has a start value to animate from.
        card.style.transition = 'none'
        card.style.transform = 'translate3d(0, 0, 0) rotate(0deg) scale(1)'
        void card.offsetWidth
      }
      card.style.transition = `transform ${EXIT_DURATION_MS}ms cubic-bezier(0.45, 0.05, 0.55, 0.95), opacity 160ms ease ${EXIT_DURATION_MS - 70}ms`
      card.style.transform = `translate3d(${offset}px, 0, 0) rotate(${rotation}deg) scale(0.97)`
      card.style.opacity = '0'
    }

    showOverlay(exiting, 1, true)

    const timer = window.setTimeout(() => {
      onSwipeRef.current(exiting)
    }, EXIT_DURATION_MS)
    return () => window.clearTimeout(timer)
  }, [exiting, showOverlay])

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
    widthRef.current = cardRef.current?.offsetWidth ?? 320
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

    // Imperative drag: update styles directly, no React render per move.
    const card = cardRef.current
    if (card) {
      card.style.transition = 'none'
      card.style.transform = `translate3d(${dx}px, 0, 0) rotate(${clamp(dx * DRAG_ROTATION, -10, 10)}deg) scale(1.012)`
    }

    const direction: SwipeDirection = dx > 0 ? 'right' : 'left'
    const target = targetFor(direction)
    const absDx = Math.abs(dx)
    if (target) {
      const threshold = getThreshold(widthRef.current)
      showOverlay(
        direction,
        Math.min(1, absDx / (threshold * 0.55)),
        true,
      )
      setLabelArmed(direction, absDx >= threshold)
    } else {
      hideOverlays(true)
    }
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
      settleCard(!cancelled)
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
    settleCard(false)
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

  const content =
    typeof children === 'function' ? children(startExit) : children

  const isInactive = disabled || exiting !== null
  const isExiting = exiting !== null
  const hasSwipeTarget = leftTarget !== null || rightTarget !== null

  return (
    <li
      ref={rowRef}
      className={cn(
        'relative list-none overflow-hidden rounded-2xl',
        className,
      )}
      style={style}
    >
      {/* Action layers revealed behind the card */}
      {rightTarget && (
        <SwipeOverlay
          ref={rightOverlayRef}
          labelRef={rightLabelRef}
          target={rightTarget}
          side="right"
        />
      )}
      {leftTarget && (
        <SwipeOverlay
          ref={leftOverlayRef}
          labelRef={leftLabelRef}
          target={leftTarget}
          side="left"
        />
      )}

      <div
        ref={cardRef}
        role="group"
        tabIndex={isInactive ? -1 : 0}
        aria-label={
          hasSwipeTarget
            ? `${ariaLabel}. Use left and right arrow keys to change status.`
            : ariaLabel
        }
        aria-disabled={isExiting}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(event) => finishGesture(event, false)}
        onPointerCancel={(event) => finishGesture(event, true)}
        onKeyDown={handleKeyDown}
        onDragStart={(event) => event.preventDefault()}
        className={cn(
          'relative z-10 touch-pan-y rounded-2xl outline-none select-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
          dragging
            ? 'cursor-grabbing'
            : isInactive
              ? 'cursor-default'
              : 'cursor-grab',
          // Only block clicks while the card is animating out; read-only
          // cards (no swipe targets) must keep their edit button clickable.
          isExiting && 'pointer-events-none',
        )}
        style={{
          transition: IDLE_TRANSITION,
          willChange: dragging || exiting !== null ? 'transform, opacity' : undefined,
        }}
      >
        {content}
      </div>
    </li>
  )
}

interface SwipeOverlayProps {
  target: PanelStatus
  side: SwipeDirection
  ref: RefObject<HTMLDivElement | null>
  labelRef: RefObject<HTMLSpanElement | null>
}

/** Static swipe background per direction; opacity is driven imperatively. */
function SwipeOverlay({ target, side, ref, labelRef }: SwipeOverlayProps) {
  const meta = STATUS_META[target]
  const Icon = meta.icon
  return (
    <div
      ref={ref}
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute inset-0 flex items-center rounded-2xl border-2 px-5 opacity-0',
        side === 'right' ? 'justify-start' : 'justify-end',
        meta.swipePanel,
      )}
      style={{ transition: 'opacity 120ms ease' }}
    >
      <span
        ref={labelRef}
        className={cn(
          'flex items-center gap-2 text-sm font-semibold transition-transform duration-200 ease-out',
          meta.swipeLabel,
        )}
        style={{ transform: 'scale(0.95)' }}
      >
        <Icon className="size-4.5" aria-hidden="true" />
        {getPanelStatusLabel(target)}
      </span>
    </div>
  )
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function getThreshold(width: number): number {
  return Math.max(64, Math.min(110, width * 0.25))
}
