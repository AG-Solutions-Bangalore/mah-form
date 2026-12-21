import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { toast } from 'sonner'
import {
  createPanelInvite,
  fetchInvitedPanels,
  fetchPanelList,
  getApiErrorMessage,
  getPanelListEndpoint,
  isNotFoundError,
  updatePanelData,
  updatePanelStatus,
} from '@/modules/panel/api'
import {
  INVITED_PANEL_STATUS,
  PANEL_STATUSES,
  type CreateInvitePayload,
  type PanelEditPayload,
  type PanelId,
  type PanelItem,
  type PanelStatus,
} from '@/modules/panel/types'
import {
  mergePanelLists,
  movePanelItem,
} from '@/modules/panel/utils/panelBoard'
import {
  PanelBoardContext,
  type MoveResult,
} from './panelBoardContext'

type ListErrors = Partial<Record<PanelStatus, string>>

function describeListError(status: PanelStatus, error: unknown): string {
  if (isNotFoundError(error)) {
    return `The API endpoint "${getPanelListEndpoint(status)}" returned 404 (route not found).`
  }
  return getApiErrorMessage(error)
}

function applyEditPayload(
  item: PanelItem,
  data: PanelEditPayload,
): PanelItem {
  return {
    ...item,
    inviteName: data.inviteName,
    title: data.title,
    functionName: data.functionName,
    noOfPeople: data.noOfPeople,
    mobile1SendType: data.mobile1SendType,
    mobile2SendType: data.mobile2SendType,
  }
}

/**
 * Panel board state backed by the live API.
 * - Each tab loads its own list endpoint (GET panel-pending-list/Pending, ...).
 *   A failing/404 list only affects that tab; the others keep working.
 * - Swipes call PUT panel-update-status/{id} with an optimistic move and a
 *   per-card rollback when the request fails.
 * - Cards moved into a tab whose list endpoint is unavailable stay visible
 *   for the session so the swipe result is never lost.
 * - Finished invites (status Invited) are loaded separately for the
 *   "people going" summary.
 */
export function PanelBoardProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<PanelItem[]>([])
  const [invitedItems, setInvitedItems] = useState<PanelItem[]>([])
  const [invitedError, setInvitedError] = useState<string | undefined>()
  const [isInitialLoading, setIsInitialLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [listErrors, setListErrors] = useState<ListErrors>({})

  // Latest board kept in a ref so rapid moves and Undo never read stale state.
  const itemsRef = useRef(items)
  const applyItems = useCallback((next: PanelItem[]) => {
    itemsRef.current = next
    setItems(next)
  }, [])

  const hydrate = useCallback(async (): Promise<ListErrors> => {
    const results = await Promise.allSettled([
      ...PANEL_STATUSES.map((status) => fetchPanelList(status)),
      fetchInvitedPanels(),
    ])

    const fetched: Partial<Record<PanelStatus, PanelItem[]>> = {}
    const failed: PanelStatus[] = []
    const errors: ListErrors = {}

    PANEL_STATUSES.forEach((status, index) => {
      const result = results[index]
      if (result.status === 'fulfilled') {
        fetched[status] = result.value
      } else {
        failed.push(status)
        errors[status] = describeListError(status, result.reason)
      }
    })

    const invitedResult = results[PANEL_STATUSES.length]
    if (invitedResult.status === 'fulfilled') {
      setInvitedItems(invitedResult.value)
      setInvitedError(undefined)
    } else {
      setInvitedError(getApiErrorMessage(invitedResult.reason))
    }

    // Failed tabs keep their session cards; records returned by several
    // status lists are assigned to a single tab instead of being copied.
    applyItems(mergePanelLists(fetched, failed, itemsRef.current))
    setListErrors(errors)
    return errors
  }, [applyItems])

  useEffect(() => {
    let active = true
    const load = async () => {
      await hydrate()
      if (active) setIsInitialLoading(false)
    }
    void load()
    return () => {
      active = false
    }
  }, [hydrate])

  const moveItem = useCallback(
    async (
      id: PanelId,
      to: PanelStatus,
      index = 0,
    ): Promise<MoveResult> => {
      const current = itemsRef.current
      const moving = current.find((item) => String(item.id) === String(id))
      if (!moving || moving.status === to) return { ok: true }

      const from = moving.status
      const restoreIndex = Math.max(
        0,
        current
          .filter((item) => item.status === from)
          .findIndex((item) => String(item.id) === String(id)),
      )
      applyItems(movePanelItem(current, id, to, index))

      try {
        await updatePanelStatus(id, to)
        return { ok: true }
      } catch (error) {
        // Reverse only this card so newer moves stay intact.
        const latest = itemsRef.current
        const movingNow = latest.find((item) => String(item.id) === String(id))
        if (movingNow && movingNow.status === to) {
          applyItems(movePanelItem(latest, id, from, restoreIndex))
        }
        toast.error(getApiErrorMessage(error))
        return { ok: false }
      }
    },
    [applyItems],
  )

  const saveItemData = useCallback(
    async (id: PanelId, data: PanelEditPayload): Promise<MoveResult> => {
      try {
        await updatePanelData(id, data)
      } catch (error) {
        toast.error(getApiErrorMessage(error))
        return { ok: false }
      }

      applyItems(
        itemsRef.current.map((item) =>
          String(item.id) === String(id) ? applyEditPayload(item, data) : item,
        ),
      )
      setInvitedItems((previous) =>
        previous.map((item) =>
          String(item.id) === String(id) ? applyEditPayload(item, data) : item,
        ),
      )
      return { ok: true }
    },
    [applyItems],
  )

  const finishInvite = useCallback(
    async (item: PanelItem, data: PanelEditPayload): Promise<MoveResult> => {
      try {
        await updatePanelData(item.id, data)
        await updatePanelStatus(item.id, INVITED_PANEL_STATUS)
      } catch (error) {
        toast.error(getApiErrorMessage(error))
        return { ok: false }
      }

      applyItems(
        itemsRef.current.filter(
          (entry) => String(entry.id) !== String(item.id),
        ),
      )
      const finished = applyEditPayload(item, data)
      setInvitedItems((previous) => [
        finished,
        ...previous.filter((entry) => String(entry.id) !== String(item.id)),
      ])
      return { ok: true }
    },
    [applyItems],
  )

  const createInvite = useCallback(
    async (data: CreateInvitePayload): Promise<MoveResult> => {
      try {
        await createPanelInvite(data)
      } catch (error) {
        toast.error(getApiErrorMessage(error))
        return { ok: false }
      }
      // The POST response has no id, so reload the lists to show the record.
      await hydrate()
      return { ok: true }
    },
    [hydrate],
  )

  const refresh = useCallback(async () => {
    setIsRefreshing(true)
    const errors = await hydrate()
    setIsRefreshing(false)

    const failed = PANEL_STATUSES.filter((status) => errors[status])
    if (failed.length === 0) {
      toast.success('Panel lists refreshed')
    } else if (failed.length === PANEL_STATUSES.length) {
      toast.error('Could not load any panel list from the API')
    } else {
      toast.warning(
        `Loaded ${PANEL_STATUSES.length - failed.length} of ${PANEL_STATUSES.length} lists — ${failed.join(', ')} unavailable (404)`,
      )
    }
  }, [hydrate])

  const value = useMemo(
    () => ({
      items,
      invitedItems,
      invitedError,
      isInitialLoading,
      isRefreshing,
      listErrors,
      moveItem,
      saveItemData,
      finishInvite,
      createInvite,
      refresh,
    }),
    [
      items,
      invitedItems,
      invitedError,
      isInitialLoading,
      isRefreshing,
      listErrors,
      moveItem,
      saveItemData,
      finishInvite,
      createInvite,
      refresh,
    ],
  )

  return (
    <PanelBoardContext.Provider value={value}>
      {children}
    </PanelBoardContext.Provider>
  )
}
