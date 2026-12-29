import type { Metadata } from 'next'
import { ChatPanel } from '@/components/dashboard/chat-panel'

export const metadata: Metadata = { title: 'AI Chat' }

export default async function ChatPage({ searchParams }: { searchParams: Promise<{ model?: string; conversation?: string }> }) {
  const { model, conversation } = await searchParams
  return <ChatPanel key={conversation ?? model ?? 'new'} initialModel={model} initialConversationId={conversation} />
}
