'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { ChatWorkspace } from '@/components/chat/ChatWorkspace';
import { useAuth } from '@/context/AuthContext';
import { useOrg } from '@/context/OrgContext';

export default function ChatPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const { base } = useOrg();

  useEffect(() => {
    if (!loading && !user) {
      router.replace(`/login?next=${base}/chat`);
    }
  }, [base, loading, router, user]);

  if (loading || !user) {
    return (
      <div className="flex h-[calc(100dvh-3.75rem)] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[var(--accent)]" />
      </div>
    );
  }

  return <ChatWorkspace />;
}
