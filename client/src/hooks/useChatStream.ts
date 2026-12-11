'use client';

import { useCallback, useRef, useState } from 'react';
import { getAccessToken, getOrCreateGuestSessionId, refreshAccessToken } from '@/lib/api';
import { clientEnv } from '@/lib/env';
import type { Citation } from '@/types/api';
import { useOrg } from '@/context/OrgContext';

export interface AutoEscalatedTicketNotice {
  ticketId: string;
  priority: string;
  subject: string;
}

export interface StreamState {
  isStreaming: boolean;
  isWakingServer: boolean;
  streamingText: string;
  citations: Citation[];
  followUps: string[];
  guardrailNotice: { blocked: boolean; layer: string; category: string; message: string } | null;
  escalateSuggested: string | null;
  autoEscalated: AutoEscalatedTicketNotice | null;
  meta: { conversationId?: string; provider?: string; model?: string; fallbackUsed?: boolean };
}

export function useChatStream() {
  const { base } = useOrg();
  const abortRef = useRef<AbortController | null>(null);
  const [state, setState] = useState<StreamState>({
    isStreaming: false,
    isWakingServer: false,
    streamingText: '',
    citations: [],
    followUps: [],
    guardrailNotice: null,
    escalateSuggested: null,
    autoEscalated: null,
    meta: {},
  });

  const stopStream = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const sendMessageStream = useCallback(
    async (
      params: { conversationId?: string; message: string },
      onComplete: (conversationId?: string) => Promise<void> | void,
      onError: (message: string) => void,
      onAutoEscalated?: (notice: AutoEscalatedTicketNotice) => void,
    ) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setState({
        isStreaming: true,
        isWakingServer: false,
        streamingText: '',
        citations: [],
        followUps: [],
        guardrailNotice: null,
        escalateSuggested: null,
        autoEscalated: null,
        meta: { conversationId: params.conversationId },
      });

      const wakeTimer = setTimeout(() => {
        setState((prev) => (prev.isStreaming ? { ...prev, isWakingServer: true } : prev));
      }, 3500);

      let resolvedConvId = params.conversationId;

      const executeFetch = async (token: string | null) => {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (token) {
          headers.Authorization = `Bearer ${token}`;
        } else {
          headers['x-guest-session-id'] = getOrCreateGuestSessionId();
        }
        return fetch(`${clientEnv.apiUrl}${base}/chat/send`, {
          method: 'POST',
          credentials: 'include',
          headers,
          body: JSON.stringify({
            conversationId: params.conversationId,
            message: params.message,
            stream: true,
          }),
          signal: controller.signal,
        });
      };

      try {
        let token = getAccessToken();
        let res = await executeFetch(token);

        if (res.status === 401 && token) {
          const refreshed = await refreshAccessToken();
          if (refreshed) {
            token = refreshed.token;
            res = await executeFetch(token);
          }
        }

        clearTimeout(wakeTimer);
        setState((prev) => ({ ...prev, isWakingServer: false }));

        if (!res.ok || !res.body) {
          const errJson = (await res.json().catch(() => null)) as {
            error?: { message?: string };
          } | null;
          throw new Error(errJson?.error?.message || `Failed to send message (${res.status})`);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split('\n\n');
          buffer = frames.pop() ?? '';

          for (const frame of frames) {
            const lines = frame.split('\n');
            let eventName = 'message';
            let dataRaw = '';
            for (const line of lines) {
              if (line.startsWith('event:')) eventName = line.slice(6).trim();
              else if (line.startsWith('data:')) dataRaw += line.slice(5).trim();
            }
            if (!dataRaw) continue;

            let payload: Record<string, unknown>;
            try {
              payload = JSON.parse(dataRaw) as Record<string, unknown>;
            } catch {
              continue;
            }
            if (eventName === 'meta') {
              resolvedConvId = String(payload.conversationId ?? resolvedConvId ?? '');
              setState((prev) => ({
                ...prev,
                meta: {
                  conversationId: resolvedConvId,
                  provider: String(payload.provider ?? ''),
                  model: String(payload.model ?? ''),
                  fallbackUsed: Boolean(payload.fallbackUsed),
                },
              }));
            } else if (eventName === 'sources') {
              setState((prev) => ({
                ...prev,
                citations: (payload.citations as Citation[]) ?? [],
              }));
            } else if (eventName === 'delta') {
              const text = String(payload.text ?? '');
              setState((prev) => ({ ...prev, streamingText: prev.streamingText + text }));
            } else if (eventName === 'guardrail') {
              setState((prev) => ({
                ...prev,
                guardrailNotice: {
                  blocked: Boolean(payload.blocked),
                  layer: String(payload.layer ?? ''),
                  category: String(payload.category ?? ''),
                  message: String(payload.message ?? ''),
                },
              }));
            } else if (eventName === 'escalate_suggested') {
              setState((prev) => ({
                ...prev,
                escalateSuggested: String(payload.reason ?? 'Human support recommended'),
              }));
            } else if (eventName === 'auto_escalated') {
              const notice: AutoEscalatedTicketNotice = {
                ticketId: String(payload.ticketId ?? ''),
                priority: String(payload.priority ?? 'high'),
                subject: String(payload.subject ?? 'Priority Support'),
              };
              setState((prev) => ({
                ...prev,
                autoEscalated: notice,
              }));
              onAutoEscalated?.(notice);
            } else if (eventName === 'followups') {
              const rawFollowUps = Array.isArray(payload.followUps)
                ? payload.followUps.map((q) => String(q)).filter(Boolean)
                : [];
              setState((prev) => ({
                ...prev,
                followUps: rawFollowUps,
              }));
            } else if (eventName === 'error') {
              onError(String(payload.message ?? 'Streaming error'));
            }
          }
        }

        await onComplete(resolvedConvId);
      } catch (err) {
        clearTimeout(wakeTimer);
        if (!controller.signal.aborted) {
          onError(err instanceof Error ? err.message : 'Unable to connect to LensBot server');
        }
      } finally {
        setState((prev) => ({ ...prev, isStreaming: false, isWakingServer: false }));
      }
    },
    [base],
  );

  return { streamState: state, sendMessageStream, stopStream };
}
