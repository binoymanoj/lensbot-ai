'use client';

import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BookCheck,
  Coins,
  Headphones,
  Loader2,
  MessageSquare,
  RefreshCw,
  ShieldAlert,
  ThumbsUp,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import type { AnalyticsDto } from '@/types/api';
import { useOrg } from '@/context/OrgContext';

export default function AdminAnalyticsPage() {
  const { base } = useOrg();
  const [analytics, setAnalytics] = useState<AnalyticsDto | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ analytics: AnalyticsDto }>(`${base}/admin/analytics`)
      .then((res) => setAnalytics(res.analytics))
      .finally(() => setLoading(false));
  }, [base]);

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[var(--accent)]" />
      </div>
    );
  }

  if (!analytics) {
    return <p className="text-sm text-rose-500">Unable to load analytics.</p>;
  }

  const cards = [
    {
      label: 'Total Conversations',
      value: analytics.totalConversations,
      sub: `${analytics.totalMessages} total messages`,
      icon: MessageSquare,
      color: 'text-[var(--accent)]',
    },
    {
      label: '30d AI Turns',
      value: analytics.chats30d,
      sub: `OpenRouter fallback: ${analytics.fallbackRatePct}% (${analytics.fallbacks30d})`,
      icon: RefreshCw,
      color: 'text-sky-500',
    },
    {
      label: 'Guardrail Blocks (30d)',
      value: analytics.guardrailBlocks30d,
      sub: `${analytics.guardrailBlockRatePct}% of 30d turns`,
      icon: ShieldAlert,
      color: 'text-amber-500',
    },
    {
      label: 'Open Support Tickets',
      value: analytics.openTickets,
      sub: 'Escalated to human specialists',
      icon: Headphones,
      color: 'text-emerald-500',
    },
    {
      label: 'Auto-Escalated (30d)',
      value: analytics.autoEscalations30d,
      sub: `${analytics.frustratedTurns30d} frustrated turns detected`,
      icon: AlertTriangle,
      color: 'text-rose-500',
    },
    {
      label: 'Indexed KB Documents',
      value: `${analytics.indexedKbDocs} / ${analytics.totalKbDocs}`,
      sub: 'Synced to Qdrant vector index',
      icon: BookCheck,
      color: 'text-violet-500',
    },
    {
      label: 'Traced Tokens (30d)',
      value: (analytics.totalTokens30d ?? 0).toLocaleString(),
      sub: `Avg latency: ${analytics.avgLatencyMs30d ?? 0}ms (${analytics.tracedTurns30d ?? 0} traces)`,
      icon: Coins,
      color: 'text-indigo-400',
    },
    {
      label: 'User Feedback',
      value: `${analytics.thumbsUp} 👍 / ${analytics.thumbsDown} 👎`,
      sub: 'Message helpfulness ratings',
      icon: ThumbsUp,
      color: 'text-teal-500',
    },
  ];

  return (
    <div>
      <div className="flex items-center gap-2.5">
        <Activity className="h-5 w-5 text-[var(--accent)]" />
        <h1 className="text-xl font-bold text-[var(--text-primary)]">
          Operations &amp; AI Analytics
        </h1>
      </div>
      <p className="mt-1 text-xs text-[var(--text-muted)]">
        Live metrics across RAG retrieval, Groq/OpenRouter routing, guardrails, and
        escalations.
      </p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)]"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--text-muted)]">{card.label}</span>
                <Icon className={`h-4 w-4 ${card.color}`} />
              </div>
              <p className="mt-2 text-2xl font-bold text-[var(--text-primary)]">{card.value}</p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">{card.sub}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
