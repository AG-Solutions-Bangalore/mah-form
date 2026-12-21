import {
  BadgeCheck,
  Ban,
  Clock3,
  MailCheck,
  type LucideIcon,
} from 'lucide-react'
import type { BadgeProps } from '@/components/ui/badge'
import type { PanelStatus } from '@/modules/panel/types'

export interface StatusMeta {
  icon: LucideIcon
  /** Background of the revealed swipe action layer. */
  swipePanel: string
  /** Text/icon colour on top of the swipe action layer. */
  swipeLabel: string
  badge: NonNullable<BadgeProps['variant']>
  /** Styles for the move button on a card. */
  actionButton: string
  /** Count chip colour when the tab is active. */
  activeCount: string
  /** Icon tint when the tab is active. */
  activeIcon: string
}

export const STATUS_META: Record<PanelStatus, StatusMeta> = {
  Invite: {
    icon: MailCheck,
    swipePanel: 'border-invite/35 bg-invite-soft',
    swipeLabel: 'text-invite',
    badge: 'invite',
    actionButton:
      'border-invite/25 bg-invite-soft/70 text-invite hover:border-invite hover:bg-invite hover:text-white dark:hover:text-black',
    activeCount: 'group-data-[state=active]:bg-invite-soft group-data-[state=active]:text-invite',
    activeIcon: 'group-data-[state=active]:text-invite',
  },
  Pending: {
    icon: Clock3,
    swipePanel: 'border-pending/35 bg-pending-soft',
    swipeLabel: 'text-pending',
    badge: 'pending',
    actionButton:
      'border-pending/25 bg-pending-soft/70 text-pending hover:border-pending hover:bg-pending hover:text-white dark:hover:text-black',
    activeCount: 'group-data-[state=active]:bg-pending-soft group-data-[state=active]:text-pending',
    activeIcon: 'group-data-[state=active]:text-pending',
  },
  'Not Required': {
    icon: Ban,
    swipePanel: 'border-not-required/35 bg-not-required-soft',
    swipeLabel: 'text-not-required',
    badge: 'not-required',
    actionButton:
      'border-not-required/25 bg-not-required-soft/70 text-not-required hover:border-not-required hover:bg-not-required hover:text-white dark:hover:text-black',
    activeCount: 'group-data-[state=active]:bg-not-required-soft group-data-[state=active]:text-not-required',
    activeIcon: 'group-data-[state=active]:text-not-required',
  },
  // Read-only tab; reuses the Invite green so no extra colour tokens are needed.
  Invited: {
    icon: BadgeCheck,
    swipePanel: 'border-invite/35 bg-invite-soft',
    swipeLabel: 'text-invite',
    badge: 'invite',
    actionButton:
      'border-invite/25 bg-invite-soft/70 text-invite hover:border-invite hover:bg-invite hover:text-white dark:hover:text-black',
    activeCount: 'group-data-[state=active]:bg-invite-soft group-data-[state=active]:text-invite',
    activeIcon: 'group-data-[state=active]:text-invite',
  },
}
