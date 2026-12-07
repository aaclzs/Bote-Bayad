import {
  Activity,
  Bell,
  ChartColumnBig,
  CircleHelp,
  Download,
  LayoutDashboard,
  Receipt,
  Settings,
  Wrench,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  end?: boolean
}

export interface NavGroup {
  id: string
  label: string
  items: NavItem[]
}

export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'main',
    label: 'Main',
    items: [{ to: '/', label: 'Overview', icon: LayoutDashboard, end: true }],
  },
  {
    id: 'management',
    label: 'Management',
    items: [
      { to: '/transactions', label: 'Transactions', icon: Receipt },
      { to: '/alerts', label: 'Alerts', icon: Bell },
      { to: '/maintenance', label: 'Maintenance', icon: Wrench },
    ],
  },
  {
    id: 'insights',
    label: 'Insights',
    items: [
      { to: '/analytics', label: 'Analytics', icon: ChartColumnBig },
      { to: '/health', label: 'System Health', icon: Activity },
      { to: '/export', label: 'Export', icon: Download },
    ],
  },
]

export const FOOTER_NAV_GROUPS: NavGroup[] = [
  {
    id: 'system',
    label: 'System',
    items: [
      { to: '/settings', label: 'Settings', icon: Settings },
      { to: '/help', label: 'Help', icon: CircleHelp },
    ],
  },
]

export const ALL_NAV_ITEMS: NavItem[] = [
  ...NAV_GROUPS.flatMap((group) => group.items),
  ...FOOTER_NAV_GROUPS.flatMap((group) => group.items),
]
