import { useContext } from 'react'
import { PanelBoardContext } from '@/modules/panel/store/panelBoardContext'

/** Access the local panel board state. Must be used inside PanelBoardProvider. */
export function usePanelBoard() {
  const context = useContext(PanelBoardContext)
  if (!context) {
    throw new Error('usePanelBoard must be used inside PanelBoardProvider')
  }
  return context
}
