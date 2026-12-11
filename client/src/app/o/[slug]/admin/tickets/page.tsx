'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Headphones, Loader2, Send } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import type { ChatMessage, TicketDto } from '@/types/api';
import { cn, formatRelativeDate } from '@/lib/utils';
import { useOrg } from '@/context/OrgContext';

export default function AdminTicketsPage() {
  const { base } = useOrg();
  const [tickets, setTickets] = useState<TicketDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailMessages, setDetailMessages] = useState<ChatMessage[]>([]);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);

  const loadTickets = useCallback(async () => {
    try {
      const res = await apiFetch<{ tickets: TicketDto[] }>(`${base}/admin/tickets`);
      setTickets(res.tickets);
    } finally {
      setLoading(false);
    }
  }, [base]);

  const loadDetail = async (ticketId: string) => {
    setSelectedId(ticketId);
    const res = await apiFetch<{ ticket: TicketDto; messages: ChatMessage[] }>(
      `${base}/admin/tickets/${ticketId}`,
    );
    setDetailMessages(res.messages);
  };

  useEffect(() => {
    let active = true;
    apiFetch<{ tickets: TicketDto[] }>(`${base}/admin/tickets`)
      .then((res) => {
        if (active) setTickets(res.tickets);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [base]);

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || !replyText.trim()) return;
    setSending(true);
    try {
      await apiFetch(`${base}/admin/tickets/${selectedId}/reply`, {
        method: 'POST',
        body: JSON.stringify({ message: replyText.trim(), status: 'in_progress' }),
      });
      setReplyText('');
      await loadDetail(selectedId);
      await loadTickets();
    } finally {
      setSending(false);
    }
  };

  const handleResolve = async (ticketId: string) => {
    await apiFetch(`${base}/admin/tickets/${ticketId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'resolved' }),
    });
    await loadTickets();
  };

  const selectedTicket = tickets.find((t) => t._id === selectedId) ?? null;

  return (
    <div>
      <div className="flex items-center gap-2">
        <Headphones className="h-5 w-5 text-[var(--accent)]" />
        <h1 className="text-xl font-bold text-[var(--text-primary)]">Human Agent Ticket Inbox</h1>
      </div>
      <p className="mt-1 text-xs text-[var(--text-muted)]">
        Review escalated customer conversations and reply directly into their chat thread.
      </p>

      {loading ? (
        <div className="flex h-48 items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-[var(--accent)]" />
        </div>
      ) : (
        <div className="mt-6 grid gap-5 lg:grid-cols-5">
          <div className="space-y-2.5 lg:col-span-2">
            {tickets.length === 0 ? (
              <p className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-xs text-[var(--text-muted)]">
                No support tickets yet.
              </p>
            ) : (
              tickets.map((t) => (
                <div
                  key={t._id}
                  onClick={() => void loadDetail(t._id)}
                  className={cn(
                    'cursor-pointer rounded-2xl border p-4 transition-colors shadow-[var(--shadow-card)]',
                    selectedId === t._id
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-xs font-semibold text-[var(--text-primary)]">
                      {t.subject}
                    </h2>
                    <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
                      {t.priority === 'high' && (
                        <span className="rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase text-rose-500">
                          High
                        </span>
                      )}
                      {t.autoEscalated && (
                        <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-medium text-amber-500">
                          Auto-Escalated
                        </span>
                      )}
                      <span
                        className={cn(
                          'rounded-full px-2 py-0.5 text-[10px] font-medium capitalize',
                          t.status === 'resolved'
                            ? 'bg-emerald-500/20 text-emerald-500'
                            : t.status === 'in_progress'
                              ? 'bg-sky-500/20 text-sky-500'
                              : 'bg-amber-500/20 text-amber-500',
                        )}
                      >
                        {t.status.replace('_', ' ')}
                      </span>
                    </div>
                  </div>
                  <p className="mt-1 line-clamp-2 text-[11px] text-[var(--text-muted)]">
                    {t.aiSummary || t.reason}
                  </p>
                  <p className="mt-2 text-[10px] text-[var(--text-muted)]">
                    {typeof t.userId === 'object' && t.userId
                      ? `${t.userId.name} (${t.userId.email})`
                      : t.guestEmail || 'Guest visitor'}{' '}
                    • {formatRelativeDate(t.createdAt)}
                  </p>
                </div>
              ))
            )}
          </div>

          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)] lg:col-span-3">
            {!selectedTicket ? (
              <p className="py-12 text-center text-xs text-[var(--text-muted)]">
                Select a ticket to inspect the transcript and reply.
              </p>
            ) : (
              <div className="flex h-full flex-col">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                        {selectedTicket.subject}
                      </h3>
                      {selectedTicket.priority === 'high' && (
                        <span className="rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase text-rose-500">
                          High Priority
                        </span>
                      )}
                      {selectedTicket.autoEscalated && (
                        <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-medium text-amber-500">
                          Auto-Escalated{selectedTicket.sentiment ? ` (${selectedTicket.sentiment})` : ''}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                      {selectedTicket.aiSummary || selectedTicket.reason}
                    </p>
                  </div>
                  {selectedTicket.status !== 'resolved' && (
                    <button
                      onClick={() => void handleResolve(selectedTicket._id)}
                      className="flex items-center gap-1 rounded-xl bg-emerald-500/20 px-3 py-1.5 text-xs font-medium text-emerald-500 hover:bg-emerald-500/30"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Mark Resolved
                    </button>
                  )}
                </div>

                <div className="my-4 max-h-96 flex-1 space-y-2.5 overflow-y-auto pr-1">
                  {detailMessages.map((m) => (
                    <div
                      key={m._id}
                      className={cn(
                        'rounded-xl border p-3 text-xs',
                        m.role === 'user'
                          ? 'border-[var(--accent)]/30 bg-[var(--accent-soft)] text-[var(--text-primary)]'
                          : m.role === 'agent'
                            ? 'border-emerald-500/30 bg-emerald-500/10 text-[var(--text-primary)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]',
                      )}
                    >
                      <p className="mb-1 text-[10px] font-semibold uppercase text-[var(--text-muted)]">
                        {m.role} • {formatRelativeDate(m.createdAt)}
                      </p>
                      <p className="whitespace-pre-wrap">{m.content}</p>
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={handleReply}
                  className="flex gap-2 border-t border-[var(--border-subtle)] pt-3"
                >
                  <input
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Write specialist reply into customer chat..."
                    className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={sending || !replyText.trim()}
                    className="flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Reply
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
