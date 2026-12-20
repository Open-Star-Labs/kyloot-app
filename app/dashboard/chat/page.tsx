import type { Metadata } from 'next'
import { ChatPanel } from '@/components/dashboard/chat-panel'

export const metadata: Metadata = { title: 'AI Chat' }

export default async function ChatPage({ searchParams }: { searchParams: Promise<{ model?: string }> }) {
  const { model } = await searchParams
  return <ChatPanel key={model} initialModel={model} />
}
