'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Loader2, Ticket } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { apiFetch } from '@/lib/api';
import type { TicketDto } from '@/types/api';
import { cn, formatRelativeDate } from '@/lib/utils';
import { useOrg } from '@/context/OrgContext';

export default function MyTicketsPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const { base } = useOrg();
  const [tickets, setTickets] = useState<TicketDto[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace(`/login?next=${base}/tickets`);
      return;
    }

    apiFetch<{ tickets: TicketDto[] }>(`${base}/tickets/mine`)
      .then((res) => setTickets(res.tickets))
      .finally(() => setLoading(false));
  }, [authLoading, base, router, user]);

  if (authLoading || loading) {
    return (
      <div className="flex h-[calc(100dvh-3.75rem)] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[var(--accent)]" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[var(--text-primary)]">My Support Tickets</h1>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Track conversations escalated to human support specialists.
          </p>
        </div>
        <Link
          href={`${base}/chat`}
          className="rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] transition-colors"
        >
          Back to Chat
        </Link>
      </div>

      <div className="mt-6 space-y-3">
        {tickets.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center shadow-[var(--shadow-card)]">
            <Ticket className="mx-auto h-8 w-8 text-[var(--text-muted)]" />
            <p className="mt-3 text-sm font-medium text-[var(--text-primary)]">
              No escalated tickets yet
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Use the &ldquo;Talk to a Human&rdquo; button inside any chat when you need specialist
              assistance.
            </p>
          </div>
        ) : (
          tickets.map((t) => (
            <div
              key={t._id}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)] transition-colors hover:border-[var(--border-strong)]"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">{t.subject}</h2>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">{t.reason}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      'rounded-full px-2.5 py-0.5 text-[11px] font-medium capitalize',
                      t.status === 'resolved'
                        ? 'bg-emerald-500/20 text-emerald-500'
                        : t.status === 'in_progress'
                          ? 'bg-sky-500/20 text-sky-500'
                          : 'bg-amber-500/20 text-amber-500',
                    )}
                  >
                    {t.status.replace('_', ' ')}
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {formatRelativeDate(t.createdAt)}
                  </span>
                </div>
              </div>

              {t.agentNotes.length > 0 && (
                <div className="mt-4 space-y-2 border-t border-[var(--border-subtle)] pt-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Latest Specialist Reply
                  </p>
                  <div className="rounded-xl bg-[var(--bg-elevated)] p-3 text-xs text-[var(--text-primary)]">
                    <span className="font-semibold text-emerald-500">
                      {t.agentNotes[t.agentNotes.length - 1]?.authorName}:
                    </span>{' '}
                    {t.agentNotes[t.agentNotes.length - 1]?.message}
                  </div>
                </div>
              )}

              <div className="mt-3 flex justify-end">
                <Link
                  href={`${base}/chat/${t.conversationId}`}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline"
                >
                  Open conversation <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
