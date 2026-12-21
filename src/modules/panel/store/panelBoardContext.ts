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
  /** Finished invites (status Invited); feeds the Invited tab and summary. */
  invitedItems: PanelItem[]
  /** Error loading the finished invites list, if any. */
  invitedError?: string
  /** True until the first load of all four lists has finished. */
  isInitialLoading: boolean
  /** True while a refresh is in flight. */
  isRefreshing: boolean
  /** Fetch errors per tab (e.g. a list endpoint returning 404). */
  listErrors: Partial<Record<PanelStatus, string>>
  /** Move an item to another status; optional index within the target group. */
  moveItem: (id: PanelId, to: PanelStatus, index?: number) => Promise<MoveResult>
  /** Save editable invite fields without changing status. */
  saveItemData: (id: PanelId, data: PanelEditPayload) => Promise<MoveResult>
  /** Save fields, mark the record Invited and move it to the Invited tab. */
  finishInvite: (item: PanelItem, data: PanelEditPayload) => Promise<MoveResult>
  /** POST a new invite, then reload the lists so it appears with its id. */
  createInvite: (data: CreateInvitePayload) => Promise<MoveResult>
  /** Re-fetch all lists from the API. */
  refresh: () => Promise<void>
}

export const PanelBoardContext = createContext<PanelBoardContextValue | null>(
  null,
)
