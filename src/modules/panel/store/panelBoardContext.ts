import { createContext } from 'react'
import type {
  CreateInvitePayload,
  PanelEditPayload,
  PanelId,
  PanelItem,
  PanelStatus,
} from '@/modules/panel/types'

export interface MoveResult {
  ok: boolean
}

export interface PanelBoardContextValue {
  items: PanelItem[]
  /** Rejected cards (status Rejected); feeds the Rejected tab and summary. */
  rejectedItems: PanelItem[]
  /** Error loading the Rejected list, if any. */
  rejectedError?: string
  /** True until the first load of all four lists has finished. */
  isInitialLoading: boolean
  /** True while a refresh is in flight. */
  isRefreshing: boolean
  /** Fetch errors per tab (e.g. a list endpoint returning 404). */
  listErrors: Partial<Record<PanelStatus, string>>
  /** Move an item to another status; optional index within the target group. */
  moveItem: (id: PanelId, to: PanelStatus, index?: number) => Promise<MoveResult>
  /** Save editable RECP fields without changing status. */
  saveItemData: (id: PanelId, data: PanelEditPayload) => Promise<MoveResult>
  /** POST a new RECP, then reload the lists so it appears with its id. */
  createInvite: (data: CreateInvitePayload) => Promise<MoveResult>
  /** Re-fetch all lists from the API. */
  refresh: () => Promise<void>
}

export const PanelBoardContext = createContext<PanelBoardContextValue | null>(
  null,
)
