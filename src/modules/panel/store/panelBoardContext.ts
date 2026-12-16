import { createContext } from 'react'
import type { PanelId, PanelItem, PanelStatus } from '@/modules/panel/types'

export interface MoveResult {
  ok: boolean
}

export interface PanelBoardContextValue {
  items: PanelItem[]
  /** True until the first load of all three lists has finished. */
  isInitialLoading: boolean
  /** True while a refresh is in flight. */
  isRefreshing: boolean
  /** Fetch errors per tab (e.g. a list endpoint returning 404). */
  listErrors: Partial<Record<PanelStatus, string>>
  /** Move an item to another status; optional index within the target group. */
  moveItem: (id: PanelId, to: PanelStatus, index?: number) => Promise<MoveResult>
  /** Re-fetch all three lists from the API. */
  refresh: () => Promise<void>
}

export const PanelBoardContext = createContext<PanelBoardContextValue | null>(
  null,
)
