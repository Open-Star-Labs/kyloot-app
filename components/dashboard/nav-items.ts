import {
  BarChart3,
  Boxes,
  CreditCard,
  History,
  KeyRound,
  LayoutGrid,
  MessageSquareText,
  Settings,
} from 'lucide-react'

export const NAV_SECTIONS = [
  {
    label: 'Workspace',
    items: [
      { href: '/dashboard', label: 'Overview', icon: LayoutGrid },
      { href: '/dashboard/chat', label: 'AI Chat', icon: MessageSquareText },
      { href: '/dashboard/history', label: 'History', icon: History },
      { href: '/dashboard/models', label: 'Models', icon: Boxes },
    ],
  },
  {
    label: 'Developers',
    items: [
      { href: '/dashboard/api', label: 'API keys', icon: KeyRound },
      { href: '/dashboard/usage', label: 'Usage', icon: BarChart3 },
    ],
  },
  {
    label: 'Account',
    items: [
      { href: '/dashboard/billing', label: 'Billing', icon: CreditCard },
      { href: '/dashboard/settings', label: 'Settings', icon: Settings },
    ],
  },
]

export const ALL_NAV_ITEMS = NAV_SECTIONS.flatMap((s) => s.items)
