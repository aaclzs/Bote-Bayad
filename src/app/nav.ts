import {
  Activity,
  Bell,
  ChartColumnBig,
  CircleHelp,
  Cpu,
  Download,
  FlaskConical,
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

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/transactions', label: 'Transactions', icon: Receipt },
  { to: '/alerts', label: 'Alerts', icon: Bell },
  { to: '/analytics', label: 'Analytics', icon: ChartColumnBig },
  { to: '/health', label: 'System Health', icon: Activity },
  { to: '/maintenance', label: 'Maintenance', icon: Wrench },
  { to: '/lab-testing', label: 'Lab Testing', icon: FlaskConical },
  { to: '/export', label: 'Export', icon: Download },
  { to: '/devices', label: 'Devices', icon: Cpu },
]

export const FOOTER_NAV_ITEMS: NavItem[] = [
  { to: '/settings', label: 'Settings', icon: Settings },
  { to: '/help', label: 'Help', icon: CircleHelp },
]

export const ALL_NAV_ITEMS: NavItem[] = [...NAV_ITEMS, ...FOOTER_NAV_ITEMS]
