import { Activity, Brain, MessageSquareText, Settings, Workflow } from 'lucide-react'

export const NAV_SECTIONS = [
  {
    label: 'Workspace',
    items: [{ href: '/dashboard/chat', label: 'AI Chat', icon: MessageSquareText }, { href: '/dashboard/providers', label: 'AI Providers', icon: Workflow }, { href: '/dashboard/usage', label: 'Token Usage', icon: Activity }, { href: '/dashboard/memory', label: 'Memory', icon: Brain }],
  },
  {
    label: 'Account',
    items: [{ href: '/dashboard/settings', label: 'Settings', icon: Settings }],
  },
]

export const ALL_NAV_ITEMS = NAV_SECTIONS.flatMap((s) => s.items)
