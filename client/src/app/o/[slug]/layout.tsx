'use client';

import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { useOptionalOrg } from '@/context/OrgContext';

export default function OrgLayout({ children }: { children: React.ReactNode }) {
  const { org, error, base } = useOptionalOrg();

  if (error) {
    return (
      <div className="p-10 text-center text-sm text-[var(--text-muted)]">
        <p>{error}</p>
        <Link href="/" className="mt-3 inline-block text-[var(--accent)] hover:underline">
          See all help desks
        </Link>
      </div>
    );
  }
  if (!org) {
    return (
      <div className="flex justify-center p-10">
        <Loader2 className="h-5 w-5 animate-spin text-[var(--text-muted)]" aria-label="Loading" />
      </div>
    );
  }
  // Remount when switching organizations so no chat or admin state carries over.
  return <div key={base} className="contents">{children}</div>;
}
