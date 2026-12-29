import { Activity, Brain, Clock3, KeyRound, Layers3, LayoutDashboard, MessageSquareText, Settings } from 'lucide-react'

export const NAV_SECTIONS = [
  {
    label: 'Workspace',
    items: [
      { href: '/dashboard/workspace', label: 'Workspace', icon: LayoutDashboard },
      { href: '/dashboard/chat', label: 'AI Chat', icon: MessageSquareText },
      { href: '/dashboard/history', label: 'History', icon: Clock3 },
      { href: '/dashboard/models', label: 'Models', icon: Layers3 },
      { href: '/dashboard/providers', label: 'Add API Key', icon: KeyRound },
      { href: '/dashboard/usage', label: 'Usage', icon: Activity },
      { href: '/dashboard/memory', label: 'Memory', icon: Brain },
    ],
  },
  {
    label: 'Account',
    items: [{ href: '/dashboard/settings', label: 'Settings', icon: Settings }],
  },
]

export const ALL_NAV_ITEMS = NAV_SECTIONS.flatMap((s) => s.items)
