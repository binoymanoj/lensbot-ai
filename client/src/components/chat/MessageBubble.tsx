'use client';

import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ArrowUpRight, ExternalLink, ThumbsDown, ThumbsUp } from 'lucide-react';
import type { ChatMessage, Citation } from '@/types/api';
import { cn, formatRelativeDate } from '@/lib/utils';

interface MessageBubbleProps {
  message: ChatMessage;
  onFeedback?: (messageId: string, feedback: 'up' | 'down' | null) => void;
  isLatestAssistant?: boolean;
  onSelectFollowUp?: (question: string) => void;
}

function safeHttpUrl(raw?: string): string {
  if (!raw) return 'https://virallens.com';
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
      ? raw
      : 'https://virallens.com';
  } catch {
    return 'https://virallens.com';
  }
}

export function CitationChips({ citations }: { citations: Citation[] }) {
  if (!citations || citations.length === 0) return null;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[var(--border-subtle)] pt-2.5">
      <span className="mr-1 text-[11px] font-medium text-[var(--text-muted)]">Sources:</span>
      {citations.map((c, idx) => (
        <a
          key={`${c.docId}-${idx}`}
          href={safeHttpUrl(c.sourceUrl)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] text-[var(--accent)] hover:border-[var(--accent)] transition-colors"
        >
          <span>{c.title}</span>
          <ExternalLink className="h-2.5 w-2.5 opacity-75" />
        </a>
      ))}
    </div>
  );
}

export function MessageBubble({
  message,
  onFeedback,
  isLatestAssistant = false,
  onSelectFollowUp,
}: MessageBubbleProps) {
  const isUser = message.role === 'user';
  const isAgent = message.role === 'agent';
  const isGuardBlocked = Boolean(message.guardrailMeta?.blocked);
  const followUps = message.followUps ?? [];

  return (
    <div className={cn('flex w-full flex-col', isUser ? 'items-end' : 'items-start')}>
      <div
        className={cn(
          'max-w-[92%] sm:max-w-[82%] rounded-2xl px-4 py-3 text-sm transition-colors',
          isUser
            ? 'bg-[var(--user-bubble)] text-[var(--user-bubble-fg)] rounded-br-sm shadow-sm'
            : isAgent
              ? 'border border-emerald-500/40 bg-emerald-500/10 text-[var(--text-primary)] rounded-bl-sm'
              : isGuardBlocked
                ? 'border border-amber-500/40 bg-amber-500/10 text-[var(--text-primary)] rounded-bl-sm'
                : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] rounded-bl-sm shadow-[var(--shadow-card)]',
        )}
      >
        {!isUser && (
          <div className="mb-1.5 flex items-center justify-between gap-3 text-[11px] text-[var(--text-muted)]">
            <span className="font-semibold text-[var(--text-secondary)]">
              {isAgent ? 'ViralLens Human Specialist' : 'ViralLens Support'}
            </span>
            {message.createdAt && <span>{formatRelativeDate(message.createdAt)}</span>}
          </div>
        )}

        <div className="markdown-body leading-relaxed break-words">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{message.content}</ReactMarkdown>
        </div>

        {!isUser && message.citations && message.citations.length > 0 && (
          <CitationChips citations={message.citations} />
        )}

        {!isUser && !isAgent && onFeedback && !message._id.startsWith('streaming-') && (
          <div className="mt-2.5 flex items-center justify-end gap-1">
            <button
              type="button"
              onClick={() => onFeedback(message._id, message.feedback === 'up' ? null : 'up')}
              aria-label="Helpful"
              className={cn(
                'rounded-lg p-1.5 transition-colors',
                message.feedback === 'up'
                  ? 'bg-emerald-500/20 text-emerald-500'
                  : 'text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]',
              )}
            >
              <ThumbsUp className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onFeedback(message._id, message.feedback === 'down' ? null : 'down')}
              aria-label="Not helpful"
              className={cn(
                'rounded-lg p-1.5 transition-colors',
                message.feedback === 'down'
                  ? 'bg-rose-500/20 text-rose-500'
                  : 'text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]',
              )}
            >
              <ThumbsDown className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {isLatestAssistant && followUps.length > 0 && onSelectFollowUp && (
        <div className="mt-2.5 flex max-w-[92%] sm:max-w-[82%] flex-wrap gap-1.5">
          {followUps.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => onSelectFollowUp(chip)}
              className="group inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-left text-xs text-[var(--text-secondary)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] hover:text-[var(--text-primary)] transition-colors"
            >
              <span>{chip}</span>
              <ArrowUpRight className="h-3 w-3 shrink-0 text-[var(--text-muted)] group-hover:text-[var(--accent)] transition-colors" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
