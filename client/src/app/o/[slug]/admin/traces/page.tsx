'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coins,
  Database,
  ExternalLink,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  Workflow,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import type { LlmTraceDto, TracesSummaryDto } from '@/types/api';
import { cn, formatRelativeDate } from '@/lib/utils';
import { useOrg } from '@/context/OrgContext';

const SPAN_LABELS: Record<string, string> = {
  input_guard: 'Layer 1 • Input Guard',
  scope_sentiment_router: 'Layer 2 • Scope & Sentiment Router',
  auto_escalation: 'Sentiment Auto-Escalation',
  rag_retrieval: 'Layer 3 • RAG Retrieval',
  llm_generation: 'LLM Response Generation',
  followup_chips: 'Layer 4 • Follow-Up Chips',
};

function statusBadgeClass(status: LlmTraceDto['status']) {
  if (status === 'completed') return 'bg-emerald-500/15 text-emerald-500';
  if (status === 'blocked_guardrail') return 'bg-rose-500/15 text-rose-500';
  if (status === 'out_of_scope') return 'bg-amber-500/15 text-amber-500';
  return 'bg-slate-500/15 text-slate-400';
}

function spanStatusClass(status: string) {
  if (status === 'ok') return 'bg-emerald-500/15 text-emerald-500';
  if (status === 'fallback') return 'bg-sky-500/15 text-sky-500';
  if (status === 'blocked') return 'bg-rose-500/15 text-rose-500';
  return 'bg-slate-500/15 text-[var(--text-muted)]';
}

function safeHttpUrl(raw?: string): string | undefined {
  if (!raw) return undefined;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? raw : undefined;
  } catch {
    return undefined;
  }
}

export default function AdminTracesPage() {
  const { base } = useOrg();
  const [items, setItems] = useState<LlmTraceDto[]>([]);
  const [summary, setSummary] = useState<TracesSummaryDto | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [fallbackOnly, setFallbackOnly] = useState(false);
  const [frustratedOnly, setFrustratedOnly] = useState(false);

  // Replay detail pane
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedTrace, setSelectedTrace] = useState<LlmTraceDto | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [showSystemPrompt, setShowSystemPrompt] = useState(false);

  const fetchTraces = useCallback(
    async (targetPage: number) => {
      const params = new URLSearchParams({
        page: String(targetPage),
        limit: '15',
      });
      if (statusFilter) params.set('status', statusFilter);
      if (fallbackOnly) params.set('fallbackOnly', 'true');
      if (frustratedOnly) params.set('frustratedOnly', 'true');
      if (search.trim()) params.set('search', search.trim());

      return apiFetch<{
        items: LlmTraceDto[];
        total: number;
        page: number;
        limit: number;
        summary: TracesSummaryDto;
      }>(`${base}/admin/traces?${params.toString()}`);
    },
    [base, fallbackOnly, frustratedOnly, search, statusFilter],
  );

  const loadTraces = useCallback(
    async (targetPage = page) => {
      setLoading(true);
      try {
        const res = await fetchTraces(targetPage);
        setItems(res.items);
        setTotal(res.total);
        setSummary(res.summary);
        setPage(res.page);
      } finally {
        setLoading(false);
      }
    },
    [fetchTraces, page],
  );

  const loadTraceDetail = async (traceId: string) => {
    setSelectedId(traceId);
    setDetailLoading(true);
    setShowSystemPrompt(false);
    try {
      const res = await apiFetch<{ trace: LlmTraceDto }>(`${base}/admin/traces/${traceId}`);
      setSelectedTrace(res.trace);
    } finally {
      setDetailLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetchTraces(1)
      .then((res) => {
        if (!active) return;
        setItems(res.items);
        setTotal(res.total);
        setSummary(res.summary);
        setPage(res.page);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
    // Re-fetch automatically when dropdown/checkbox filters change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, statusFilter, fallbackOnly, frustratedOnly]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void loadTraces(1);
  };

  const totalPages = Math.max(1, Math.ceil(total / 15));

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Workflow className="h-5 w-5 text-[var(--accent)]" />
            <h1 className="text-xl font-bold text-[var(--text-primary)]">
              LLM Tracing &amp; RAG Inspector
            </h1>
          </div>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Inspect end-to-end token usage, prompt-to-response trace replays, and retrieved Qdrant KB
            chunks directly inside the admin portal.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadTraces(page)}
          className="flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
        >
          <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
          Refresh
        </button>
      </div>

      {/* Summary Metrics Strip */}
      {summary && (
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)]">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>Tokens Used (30d)</span>
              <Coins className="h-4 w-4 text-[var(--accent)]" />
            </div>
            <p className="mt-1.5 text-xl font-bold text-[var(--text-primary)]">
              {summary.totalTokens30d.toLocaleString()}
            </p>
            <p className="mt-1 text-[11px] text-[var(--text-muted)]">
              {summary.totalPromptTokens30d.toLocaleString()} in /{' '}
              {summary.totalCompletionTokens30d.toLocaleString()} out ({summary.avgTokensPerTurn}
              /turn)
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)]">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>Response Latency (30d)</span>
              <Clock className="h-4 w-4 text-sky-400" />
            </div>
            <p className="mt-1.5 text-xl font-bold text-[var(--text-primary)]">
              {summary.avgLatencyMs}ms avg
            </p>
            <p className="mt-1 text-[11px] text-[var(--text-muted)]">
              p95: {summary.p95LatencyMs}ms • {summary.totalTraces30d} traced turns
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)]">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>RAG Retrieval Speed</span>
              <Database className="h-4 w-4 text-emerald-400" />
            </div>
            <p className="mt-1.5 text-xl font-bold text-[var(--text-primary)]">
              {summary.avgRagLatencyMs}ms avg
            </p>
            <p className="mt-1 text-[11px] text-[var(--text-muted)]">
              Vector search &amp; chunk ranking latency
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)]">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>Safety &amp; Routing (30d)</span>
              <ShieldAlert className="h-4 w-4 text-amber-400" />
            </div>
            <p className="mt-1.5 text-xl font-bold text-[var(--text-primary)]">
              {summary.fallbackCount30d} fallbacks
            </p>
            <p className="mt-1 text-[11px] text-[var(--text-muted)]">
              {summary.blockedCount30d} blocked • {summary.autoEscalatedCount30d} auto-escalated
            </p>
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <form
        onSubmit={handleSearchSubmit}
        className="mt-5 flex flex-wrap items-center gap-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3"
      >
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search user prompt, rewritten query, response, or model..."
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-2 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
        >
          <option value="">All Statuses</option>
          <option value="completed">Completed</option>
          <option value="out_of_scope">Out of Scope</option>
          <option value="blocked_guardrail">Blocked Guardrail</option>
        </select>

        <label className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-secondary)]">
          <input
            type="checkbox"
            checked={fallbackOnly}
            onChange={(e) => setFallbackOnly(e.target.checked)}
            className="accent-[var(--accent)]"
          />
          Fallbacks
        </label>

        <label className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-secondary)]">
          <input
            type="checkbox"
            checked={frustratedOnly}
            onChange={(e) => setFrustratedOnly(e.target.checked)}
            className="accent-[var(--accent)]"
          />
          Frustrated
        </label>

        <button
          type="submit"
          className="rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
        >
          Filter
        </button>
      </form>

      {/* Trace List + Detail Replay */}
      <div className="mt-5 grid gap-5 lg:grid-cols-12">
        {/* Left List */}
        <div className="space-y-2.5 lg:col-span-5">
          {loading ? (
            <div className="flex h-48 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              <Loader2 className="h-6 w-6 animate-spin text-[var(--accent)]" />
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center text-xs text-[var(--text-muted)]">
              No LLM traces match your current filters yet. Send a chat message to record a trace.
            </div>
          ) : (
            items.map((trace) => (
              <div
                key={trace._id}
                onClick={() => void loadTraceDetail(trace._id)}
                className={cn(
                  'cursor-pointer rounded-2xl border p-3.5 transition-colors shadow-[var(--shadow-card)]',
                  selectedId === trace._id
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]',
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="line-clamp-2 text-xs font-semibold text-[var(--text-primary)]">
                    {trace.userMessage}
                  </p>
                  <span
                    className={cn(
                      'shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium',
                      statusBadgeClass(trace.status),
                    )}
                  >
                    {trace.status.replace('_', ' ')}
                  </span>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px]">
                  <span className="rounded-md bg-[var(--bg-elevated)] px-1.5 py-0.5 font-medium text-[var(--text-secondary)]">
                    {trace.generation.provider}/{trace.generation.model}
                  </span>
                  {trace.generation.fallbackUsed && (
                    <span className="rounded-md bg-sky-500/15 px-1.5 py-0.5 font-medium text-sky-400">
                      Fallback
                    </span>
                  )}
                  {trace.routing.autoEscalated && (
                    <span className="rounded-md bg-rose-500/15 px-1.5 py-0.5 font-medium text-rose-400">
                      Auto-Escalated
                    </span>
                  )}
                  <span className="rounded-md bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[var(--text-muted)]">
                    {trace.rag.matchedCount} KB chunks
                  </span>
                </div>

                <div className="mt-2 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                  <span>
                    {trace.tokenUsage.totalTokens.toLocaleString()} tok
                    {trace.tokenUsage.estimated ? ' (est.)' : ''} • {trace.totalLatencyMs}ms
                  </span>
                  <span>{formatRelativeDate(trace.createdAt)}</span>
                </div>
              </div>
            ))
          )}

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs text-[var(--text-muted)]">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => void loadTraces(page - 1)}
                className="flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Prev
              </button>
              <span>
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => void loadTraces(page + 1)}
                className="flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 disabled:opacity-40"
              >
                Next <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Right Replay & RAG Inspector */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)] lg:col-span-7">
          {detailLoading ? (
            <div className="flex h-64 items-center justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-[var(--accent)]" />
            </div>
          ) : !selectedTrace ? (
            <div className="flex h-64 flex-col items-center justify-center text-center text-xs text-[var(--text-muted)]">
              <Sparkles className="mb-2 h-6 w-6 text-[var(--accent)] opacity-80" />
              Select any trace on the left to replay the prompt pipeline, inspect token usage, and
              examine retrieved RAG chunks.
            </div>
          ) : (
            <div className="space-y-5">
              {/* Header */}
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        'rounded-full px-2.5 py-0.5 text-[10px] font-semibold',
                        statusBadgeClass(selectedTrace.status),
                      )}
                    >
                      {selectedTrace.status.replace('_', ' ')}
                    </span>
                    <span className="rounded-full bg-[var(--bg-elevated)] px-2.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                      Intent: {selectedTrace.routing.intent}
                    </span>
                    <span className="rounded-full bg-[var(--bg-elevated)] px-2.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                      Sentiment: {selectedTrace.routing.sentiment} (
                      {selectedTrace.routing.frustrationScore})
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
                    Trace ID: <span className="font-mono">{selectedTrace._id}</span> •{' '}
                    {new Date(selectedTrace.createdAt).toLocaleString()}
                  </p>
                </div>

                <div className="text-right text-xs">
                  <p className="font-semibold text-[var(--text-primary)]">
                    {selectedTrace.tokenUsage.totalTokens.toLocaleString()} tokens
                    {selectedTrace.tokenUsage.estimated ? ' (est.)' : ''}
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {selectedTrace.tokenUsage.promptTokens} prompt +{' '}
                    {selectedTrace.tokenUsage.completionTokens} completion •{' '}
                    {selectedTrace.totalLatencyMs}ms
                  </p>
                </div>
              </div>

              {/* Execution Waterfall */}
              <div>
                <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Pipeline Span Waterfall
                </h2>
                <div className="space-y-2">
                  {selectedTrace.steps.map((step, idx) => {
                    const widthPct =
                      selectedTrace.totalLatencyMs > 0
                        ? Math.max(4, Math.min(100, Math.round((step.latencyMs / selectedTrace.totalLatencyMs) * 100)))
                        : 10;
                    return (
                      <div
                        key={`${step.name}-${idx}`}
                        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-2.5 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-[var(--text-primary)]">
                              {SPAN_LABELS[step.name] ?? step.name}
                            </span>
                            <span
                              className={cn(
                                'rounded-full px-2 py-0.5 text-[10px] font-medium',
                                spanStatusClass(step.status),
                              )}
                            >
                              {step.status}
                            </span>
                            {step.model && (
                              <span className="font-mono text-[10px] text-[var(--text-muted)]">
                                {step.provider}/{step.model}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-3 text-[11px] text-[var(--text-muted)]">
                            {step.totalTokens !== undefined && step.totalTokens > 0 && (
                              <span>
                                {step.promptTokens ?? 0} in / {step.completionTokens ?? 0} out
                              </span>
                            )}
                            <span className="font-semibold text-[var(--text-secondary)]">
                              {step.latencyMs}ms
                            </span>
                          </div>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                          <div
                            className="h-full rounded-full bg-[var(--accent)]"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                        {step.detail && (
                          <p className="mt-1 text-[11px] text-[var(--text-muted)]">{step.detail}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Prompt-to-Response Replay */}
              <div className="space-y-3">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Prompt-to-Response Replay
                </h2>

                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs">
                  <p className="text-[10px] font-semibold uppercase text-[var(--accent)]">
                    1. User Input
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-[var(--text-primary)]">
                    {selectedTrace.userMessage}
                  </p>
                  {selectedTrace.routing.standaloneQuery &&
                    selectedTrace.routing.standaloneQuery !== selectedTrace.userMessage && (
                      <div className="mt-2 border-t border-[var(--border-subtle)] pt-2">
                        <span className="text-[10px] font-semibold uppercase text-[var(--text-muted)]">
                          Rewritten Standalone Query:{' '}
                        </span>
                        <span className="text-[var(--text-secondary)]">
                          {selectedTrace.routing.standaloneQuery}
                        </span>
                      </div>
                    )}
                </div>

                {selectedTrace.generation.systemPrompt && (
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 text-xs">
                    <button
                      type="button"
                      onClick={() => setShowSystemPrompt((v) => !v)}
                      className="flex w-full items-center justify-between px-3 py-2.5 text-left font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      <span>
                        2. System Prompt &amp; Grounded Context (
                        {selectedTrace.generation.historyTurnsCount} history turns)
                      </span>
                      <ChevronDown
                        className={cn(
                          'h-4 w-4 transition-transform',
                          showSystemPrompt && 'rotate-180',
                        )}
                      />
                    </button>
                    {showSystemPrompt && (
                      <pre className="max-h-72 overflow-y-auto whitespace-pre-wrap border-t border-[var(--border-subtle)] bg-[var(--bg-app)] p-3 font-mono text-[11px] leading-relaxed text-[var(--text-secondary)]">
                        {selectedTrace.generation.systemPrompt}
                      </pre>
                    )}
                  </div>
                )}

                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[10px] font-semibold uppercase text-emerald-500">
                      3. Assistant Response ({selectedTrace.generation.provider}/
                      {selectedTrace.generation.model})
                    </p>
                    <span className="text-[10px] text-[var(--text-muted)]">
                      temp={selectedTrace.generation.temperature}
                      {selectedTrace.generation.empathyMode ? ' • empathy mode' : ''}
                      {selectedTrace.generation.outputLeaked ? ' • redacted secret' : ''}
                    </span>
                  </div>
                  <p className="mt-1.5 whitespace-pre-wrap text-[var(--text-primary)]">
                    {selectedTrace.assistantResponse}
                  </p>
                  {selectedTrace.generation.followUps.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-[var(--border-subtle)] pt-2">
                      {selectedTrace.generation.followUps.map((chip) => (
                        <span
                          key={chip}
                          className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[10px] text-[var(--text-secondary)]"
                        >
                          {chip}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* RAG Inspection Panel */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    RAG Chunk Inspection
                  </h2>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
                    <span className="rounded-md bg-[var(--bg-elevated)] px-2 py-0.5 font-medium text-[var(--text-secondary)]">
                      mode: {selectedTrace.rag.mode}
                    </span>
                    <span>topK={selectedTrace.rag.topK}</span>
                    <span>threshold={selectedTrace.rag.scoreThreshold}</span>
                    <span>{selectedTrace.rag.latencyMs}ms</span>
                  </div>
                </div>

                {selectedTrace.rag.queryUsed && (
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Query embedded:{' '}
                    <span className="text-[var(--text-secondary)]">
                      {selectedTrace.rag.queryUsed}
                    </span>
                  </p>
                )}

                {!selectedTrace.rag.chunks || selectedTrace.rag.chunks.length === 0 ? (
                  <p className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 p-3 text-xs text-[var(--text-muted)]">
                    No KB chunks were injected for this turn ({selectedTrace.rag.mode}).
                  </p>
                ) : (
                  <div className="space-y-2">
                    {selectedTrace.rag.chunks.map((chunk, i) => (
                      <div
                        key={`${chunk.docId}-${i}`}
                        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 p-3 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-[var(--text-primary)]">
                              {chunk.title}
                            </span>
                            <span className="rounded-md bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
                              {chunk.category}
                            </span>
                            {chunk.chunkIndex !== null && chunk.chunkIndex !== undefined && (
                              <span className="font-mono text-[10px] text-[var(--text-muted)]">
                                chunk #{chunk.chunkIndex}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent)]">
                              score {chunk.score.toFixed(3)}
                            </span>
                            {chunk.sourceUrl && (
                              <a
                                href={safeHttpUrl(chunk.sourceUrl)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[var(--accent)] hover:underline"
                                title={safeHttpUrl(chunk.sourceUrl)}
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            )}
                          </div>
                        </div>
                        {chunk.textPreview && (
                          <p className="mt-2 whitespace-pre-wrap text-[11px] leading-relaxed text-[var(--text-secondary)]">
                            {chunk.textPreview}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
