'use client';

import { use } from 'react';
import { ChatWorkspace } from '@/components/chat/ChatWorkspace';

export default function ConversationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  return <ChatWorkspace initialConversationId={id} />;
}
