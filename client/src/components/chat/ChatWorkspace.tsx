"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Headphones,
  Loader2,
  Maximize2,
  Menu,
  MessageSquarePlus,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  Send,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import {
  useChatStream,
  type AutoEscalatedTicketNotice,
} from "@/hooks/useChatStream";
import { apiFetch, getOrCreateGuestSessionId } from "@/lib/api";
import type { ChatMessage, ConversationSummary } from "@/types/api";
import { cn, formatRelativeDate } from "@/lib/utils";
import { EscalateDialog } from "./EscalateDialog";
import { CitationChips, MessageBubble } from "./MessageBubble";

const PROMPT_STARTERS = [
  "What AI & custom software solutions does ViralLens build?",
  "Tell me about ViralLens Clinics AI booking & the $5k ABA Growth Pilot.",
  "How does ViralLens GEO (Generative Engine Optimization) work and what does it cost?",
  "Where are ViralLens offices located and what engineering roles are open?",
];

const SIDEBAR_WIDTH_KEY = "lensbot_sidebar_width";
const SIDEBAR_COLLAPSED_KEY = "lensbot_sidebar_collapsed";
const CHAT_WIDE_KEY = "lensbot_chat_wide";
const MIN_SIDEBAR_WIDTH = 220;
const MAX_SIDEBAR_WIDTH = 440;
const DEFAULT_SIDEBAR_WIDTH = 288;

export function ChatWorkspace({
  initialConversationId,
}: {
  initialConversationId?: string;
}) {
  const { user, loading: authLoading } = useAuth();
  const { streamState, sendMessageStream, stopStream } = useChatStream();

  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(
    initialConversationId ?? null,
  );
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [escalateOpen, setEscalateOpen] = useState(false);
  const [escalatedBanner, setEscalatedBanner] = useState(false);
  const [autoEscalatedTicket, setAutoEscalatedTicket] =
    useState<AutoEscalatedTicketNotice | null>(null);
  const [guestTicketEmail, setGuestTicketEmail] = useState("");
  const [guestEmailSaving, setGuestEmailSaving] = useState(false);
  const [guestEmailSaved, setGuestEmailSaved] = useState(false);

  // Persisted desktop layout preferences
  const [sidebarWidth, setSidebarWidth] = useState(DEFAULT_SIDEBAR_WIDTH);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [wideMode, setWideMode] = useState(false);
  const [isResizing, setIsResizing] = useState(false);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const tempSeqRef = useRef(0);

  // Hydrate persisted UI layout settings
  useEffect(() => {
    const savedWidth = Number(localStorage.getItem(SIDEBAR_WIDTH_KEY));
    const savedCollapsed =
      localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "true";
    const savedWide = localStorage.getItem(CHAT_WIDE_KEY) === "true";

    queueMicrotask(() => {
      if (
        !Number.isNaN(savedWidth) &&
        savedWidth >= MIN_SIDEBAR_WIDTH &&
        savedWidth <= MAX_SIDEBAR_WIDTH
      ) {
        setSidebarWidth(savedWidth);
      }
      setSidebarCollapsed(savedCollapsed);
      setWideMode(savedWide);
    });
  }, []);

  // Desktop sidebar drag-to-resize
  useEffect(() => {
    if (!isResizing) return;

    const handleMove = (e: MouseEvent) => {
      const clamped = Math.min(
        MAX_SIDEBAR_WIDTH,
        Math.max(MIN_SIDEBAR_WIDTH, e.clientX),
      );
      setSidebarWidth(clamped);
    };

    const handleUp = () => {
      setIsResizing(false);
      localStorage.setItem(SIDEBAR_WIDTH_KEY, String(sidebarWidth));
    };

    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    window.addEventListener("mousemove", handleMove);
    window.addEventListener("mouseup", handleUp);

    return () => {
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      window.removeEventListener("mousemove", handleMove);
      window.removeEventListener("mouseup", handleUp);
    };
  }, [isResizing, sidebarWidth]);

  const toggleDesktopCollapse = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(next));
      return next;
    });
  };

  const toggleWideMode = () => {
    setWideMode((prev) => {
      const next = !prev;
      localStorage.setItem(CHAT_WIDE_KEY, String(next));
      return next;
    });
  };

  const loadHistory = useCallback(async () => {
    try {
      if (!user) getOrCreateGuestSessionId();
      const data = await apiFetch<{ items: ConversationSummary[] }>(
        "/chat/history",
        {
          includeGuest: true,
        },
      );
      setConversations(data.items);
    } catch {
      // Ignore initial empty history load failures cleanly
    }
  }, [user]);

  const loadConversation = useCallback(async (convId: string) => {
    try {
      const data = await apiFetch<{
        conversation: ConversationSummary;
        messages: ChatMessage[];
      }>(`/chat/conversations/${convId}`, { includeGuest: true });
      setErrorMsg("");
      setActiveConvId(convId);
      setMessages(data.messages);
      setEscalatedBanner(data.conversation.status === "escalated");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Unable to load conversation",
      );
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    let active = true;
    if (!user) getOrCreateGuestSessionId();

    apiFetch<{ items: ConversationSummary[] }>("/chat/history", {
      includeGuest: true,
    })
      .then((data) => {
        if (active) setConversations(data.items);
      })
      .catch(() => { });

    if (initialConversationId) {
      apiFetch<{ conversation: ConversationSummary; messages: ChatMessage[] }>(
        `/chat/conversations/${initialConversationId}`,
        { includeGuest: true },
      )
        .then((data) => {
          if (!active) return;
          setActiveConvId(initialConversationId);
          setMessages(data.messages);
          setEscalatedBanner(data.conversation.status === "escalated");
        })
        .catch((err) => {
          if (active) {
            setErrorMsg(
              err instanceof Error
                ? err.message
                : "Unable to load conversation",
            );
          }
        });
    }

    return () => {
      active = false;
    };
  }, [authLoading, initialConversationId, user]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamState.streamingText]);

  const handleNewChat = () => {
    setActiveConvId(null);
    setMessages([]);
    setErrorMsg("");
    setEscalatedBanner(false);
    setAutoEscalatedTicket(null);
    setGuestTicketEmail("");
    setGuestEmailSaved(false);
    setMobileSidebarOpen(false);
  };

  const handleSaveGuestTicketEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!autoEscalatedTicket || !guestTicketEmail.trim()) return;
    setGuestEmailSaving(true);
    try {
      await apiFetch(`/tickets/${autoEscalatedTicket.ticketId}/guest-email`, {
        method: "PATCH",
        includeGuest: true,
        body: JSON.stringify({ guestEmail: guestTicketEmail.trim() }),
      });
      setGuestEmailSaved(true);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Unable to save contact email",
      );
    } finally {
      setGuestEmailSaving(false);
    }
  };

  const handleDeleteConversation = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await apiFetch(`/chat/conversations/${id}`, {
        method: "DELETE",
        includeGuest: true,
      });
      setConversations((prev) => prev.filter((c) => c._id !== id));
      if (activeConvId === id) {
        handleNewChat();
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to delete conversation",
      );
    }
  };

  const handleFeedback = async (
    messageId: string,
    feedback: "up" | "down" | null,
  ) => {
    try {
      await apiFetch(`/chat/messages/${messageId}/feedback`, {
        method: "PATCH",
        includeGuest: true,
        body: JSON.stringify({ feedback }),
      });
      setMessages((prev) =>
        prev.map((m) => (m._id === messageId ? { ...m, feedback } : m)),
      );
    } catch {
      // Non-blocking feedback update
    }
  };

  const handleSend = async (textOverride?: string) => {
    const trimmed = (textOverride ?? input).trim();
    if (!trimmed || streamState.isStreaming) return;

    setErrorMsg("");
    if (!textOverride) setInput("");

    tempSeqRef.current += 1;
    const optimisticUserMsg: ChatMessage = {
      _id: `temp-${tempSeqRef.current}`,
      conversationId: activeConvId ?? "pending",
      role: "user",
      content: trimmed,
      createdAt: "",
    };
    setMessages((prev) => [...prev, optimisticUserMsg]);

    await sendMessageStream(
      { conversationId: activeConvId ?? undefined, message: trimmed },
      async (resolvedConvId) => {
        const targetId = resolvedConvId || activeConvId;
        await loadHistory();
        if (targetId) {
          await loadConversation(targetId);
        }
      },
      (errText) => {
        setErrorMsg(errText);
      },
      (notice) => {
        setAutoEscalatedTicket(notice);
        setEscalatedBanner(true);
        setGuestEmailSaved(false);
      },
    );
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const contentWidthClass = wideMode ? "max-w-5xl" : "max-w-3xl";

  return (
    <div className="relative flex h-[calc(100dvh-3.75rem)] w-full overflow-hidden bg-[var(--bg-app)]">
      {/* Mobile Sidebar Backdrop */}
      {mobileSidebarOpen && (
        <div
          onClick={() => setMobileSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-black/60 backdrop-blur-xs lg:hidden"
        />
      )}

      {/* Conversation History Sidebar (Mobile Drawer + Resizable/Collapsible Desktop) */}
      <aside
        style={
          { "--desktop-sidebar-w": `${sidebarWidth}px` } as React.CSSProperties
        }
        className={cn(
          "fixed inset-y-0 left-0 z-40 mt-15 flex w-[82vw] max-w-[320px] flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-transform duration-200 lg:static lg:mt-0 lg:max-w-none lg:shrink-0 lg:transition-none",
          mobileSidebarOpen
            ? "translate-x-0"
            : "-translate-x-full lg:translate-x-0",
          sidebarCollapsed ? "lg:hidden" : "lg:w-[var(--desktop-sidebar-w)]",
        )}
      >
        <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] p-3">
          <button
            onClick={handleNewChat}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-3 py-2.5 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] transition-colors shadow-sm"
          >
            <MessageSquarePlus className="h-4 w-4" />
            New Support Chat
          </button>

          <button
            onClick={toggleDesktopCollapse}
            title="Collapse sidebar"
            aria-label="Collapse sidebar"
            className="hidden lg:flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] transition-colors"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>

          <button
            onClick={() => setMobileSidebarOpen(false)}
            aria-label="Close sidebar"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2.5 space-y-1">
          <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            {user ? "Your Conversations" : "Guest Session History"}
          </p>
          {conversations.length === 0 ? (
            <p className="px-2 py-4 text-xs text-[var(--text-muted)]">
              No past conversations yet. Ask anything about ViralLens!
            </p>
          ) : (
            conversations.map((conv) => (
              <div
                key={conv._id}
                onClick={() => {
                  setAutoEscalatedTicket(null);
                  setGuestTicketEmail("");
                  setGuestEmailSaved(false);
                  void loadConversation(conv._id);
                  setMobileSidebarOpen(false);
                }}
                className={cn(
                  "group flex cursor-pointer items-center justify-between rounded-xl px-3 py-2.5 text-xs transition-colors",
                  activeConvId === conv._id
                    ? "border border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--text-primary)]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]",
                )}
              >
                <div className="min-w-0 flex-1 pr-2">
                  <p className="truncate font-medium">{conv.title}</p>
                  <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                    {formatRelativeDate(conv.lastMessageAt)}
                    {conv.status === "escalated" ? " • Escalated" : ""}
                  </p>
                </div>
                <button
                  onClick={(e) => handleDeleteConversation(conv._id, e)}
                  title="Delete conversation"
                  aria-label="Delete conversation"
                  className="rounded-lg p-1.5 text-[var(--text-muted)] opacity-80 lg:opacity-0 lg:group-hover:opacity-100 hover:bg-[var(--bg-subtle)] hover:text-rose-500 transition-all"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>

        {!user && (
          <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3.5 text-xs text-[var(--text-muted)]">
            <p className="font-medium text-[var(--text-primary)]">
              Guest Mode Active
            </p>
            <p className="mt-1 text-[11px] leading-relaxed">
              <Link
                href="/signup"
                className="font-medium text-[var(--accent)] hover:underline"
              >
                Create an account
              </Link>{" "}
              or{" "}
              <Link
                href="/login"
                className="font-medium text-[var(--accent)] hover:underline"
              >
                log in
              </Link>{" "}
              to sync your history across devices.
            </p>
          </div>
        )}
      </aside>

      {/* Desktop Drag-to-Resize Handle */}
      {!sidebarCollapsed && (
        <div
          role="separator"
          aria-orientation="vertical"
          title="Drag to resize sidebar (double-click to reset)"
          onMouseDown={() => setIsResizing(true)}
          onDoubleClick={() => {
            setSidebarWidth(DEFAULT_SIDEBAR_WIDTH);
            localStorage.setItem(
              SIDEBAR_WIDTH_KEY,
              String(DEFAULT_SIDEBAR_WIDTH),
            );
          }}
          className={cn(
            "hidden lg:block w-1.5 shrink-0 cursor-col-resize bg-transparent hover:bg-[var(--accent)]/40 transition-colors",
            isResizing && "bg-[var(--accent)]/60",
          )}
        />
      )}

      {/* Main Chat Area */}
      <main className="relative flex min-w-0 flex-1 flex-col bg-[var(--bg-app)]">
        {/* Sub-header */}
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/50 px-3 py-2.5 sm:px-5">
          <div className="flex items-center gap-2">
            {/* Mobile drawer button */}
            <button
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open conversation history"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            {/* Desktop expand sidebar button when collapsed */}
            {sidebarCollapsed && (
              <div className="hidden lg:flex items-center gap-1.5">
                <button
                  onClick={toggleDesktopCollapse}
                  title="Expand sidebar"
                  aria-label="Expand sidebar"
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] transition-colors"
                >
                  <PanelLeftOpen className="h-4 w-4" />
                </button>
                <button
                  onClick={handleNewChat}
                  title="New support chat"
                  className="flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] transition-colors"
                >
                  <MessageSquarePlus className="h-3.5 w-3.5" />
                  <span>New Chat</span>
                </button>
              </div>
            )}

            <div className="flex items-center gap-2 pl-1">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                ViralLens Support • Online
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleWideMode}
              title={wideMode ? "Standard chat width" : "Wide chat width"}
              aria-label="Toggle chat width"
              className="hidden lg:flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] transition-colors"
            >
              {wideMode ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
              <span>{wideMode ? "Standard" : "Wide"}</span>
            </button>

            {activeConvId && (
              <button
                onClick={() => setEscalateOpen(true)}
                className="flex h-9 items-center gap-1.5 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-3 text-xs font-semibold text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-fg)] transition-colors"
              >
                <Headphones className="h-3.5 w-3.5" />
                <span className="hidden xs:inline sm:inline">
                  Talk to a Human
                </span>
                <span className="sm:hidden">Human</span>
              </button>
            )}
          </div>
        </div>

        {autoEscalatedTicket ? (
          <div className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-[var(--text-primary)]">
            <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-600 dark:text-amber-400">
                  High Priority Ticket
                </span>
                <span>
                  We&apos;ve flagged this conversation for urgent review by a
                  ViralLens human specialist.
                </span>
              </div>
              {!user &&
                (guestEmailSaved ? (
                  <span className="text-[11px] font-medium text-emerald-500">
                    Contact email saved - our specialist will follow up there
                    too.
                  </span>
                ) : (
                  <form
                    onSubmit={handleSaveGuestTicketEmail}
                    className="flex flex-wrap items-center gap-1.5"
                  >
                    <input
                      type="email"
                      required
                      value={guestTicketEmail}
                      onChange={(e) => setGuestTicketEmail(e.target.value)}
                      placeholder="Optional email for updates..."
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={guestEmailSaving || !guestTicketEmail.trim()}
                      className="rounded-lg bg-[var(--accent)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-50"
                    >
                      {guestEmailSaving ? "Saving..." : "Save"}
                    </button>
                  </form>
                ))}
            </div>
          </div>
        ) : (
          escalatedBanner && (
            <div className="border-b border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs text-emerald-500">
              This conversation has been escalated to ViralLens human support.
              Specialist replies will appear below.
            </div>
          )
        )}

        {/* Messages Feed */}
        <div className="flex-1 overflow-y-auto px-3 py-5 sm:px-6 sm:py-6">
          <div
            className={cn(
              "mx-auto space-y-5 transition-all duration-200",
              contentWidthClass,
            )}
          >
            {messages.length === 0 && !streamState.isStreaming && (
              <div className="relative overflow-hidden rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-9 text-center shadow-[var(--shadow-card)]">
                <div
                  aria-hidden
                  className="pointer-events-none absolute -top-24 left-1/2 h-48 w-96 -translate-x-1/2 rounded-full blur-3xl opacity-30"
                  style={{ background: "var(--accent)" }}
                />

                <div className="relative">
                  <span className="inline-block rounded-full border border-[var(--accent)]/30 bg-[var(--accent-soft)] px-3 py-1 text-[11px] font-semibold text-[var(--accent)]">
                    virallens.com Support Desk
                  </span>
                  <h1 className="mt-3 text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                    Welcome to ViralLens Customer Support
                  </h1>
                  <p className="mx-auto mt-2.5 max-w-xl text-xs sm:text-sm leading-relaxed text-[var(--text-muted)]">
                    Ask anything about{" "}
                    <span className="font-medium text-[var(--text-primary)]">
                      virallens.com
                    </span>{" "}
                    - our AI &amp; Tech Solutions, intelligent automation,
                    Digital Marketing &amp; Growth, AI Research, Creative
                    Studio, or getting started.
                  </p>

                  <div className="mt-6 grid gap-2.5 sm:grid-cols-2 text-left">
                    {PROMPT_STARTERS.map((starter) => (
                      <button
                        key={starter}
                        onClick={() => void handleSend(starter)}
                        className="group flex items-start justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-3.5 text-xs text-[var(--text-secondary)] hover:border-[var(--accent)]/60 hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] transition-all"
                      >
                        <span className="leading-relaxed">{starter}</span>
                        <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] group-hover:translate-x-0.5 group-hover:text-[var(--accent)] transition-all" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {(() => {
              let lastAssistantIdx = -1;
              for (let i = messages.length - 1; i >= 0; i -= 1) {
                if (messages[i]?.role === "assistant") {
                  lastAssistantIdx = i;
                  break;
                }
              }
              return messages.map((msg, idx) => (
                <MessageBubble
                  key={msg._id}
                  message={msg}
                  onFeedback={handleFeedback}
                  isLatestAssistant={
                    idx === lastAssistantIdx && !streamState.isStreaming
                  }
                  onSelectFollowUp={(q) => void handleSend(q)}
                />
              ));
            })()}

            {/* Active Streaming Bubble */}
            {streamState.isStreaming && (
              <div className="space-y-2">
                {streamState.isWakingServer && (
                  <div className="flex items-center gap-2 rounded-xl border border-[var(--accent)]/30 bg-[var(--accent-soft)] px-3.5 py-2 text-xs text-[var(--text-primary)]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent)]" />
                    Connecting to ViralLens Support...
                  </div>
                )}

                {streamState.streamingText ? (
                  <MessageBubble
                    message={{
                      _id: "streaming-live",
                      conversationId: activeConvId ?? "pending",
                      role: "assistant",
                      content: streamState.streamingText,
                      citations: streamState.citations,
                      createdAt: "",
                    }}
                  />
                ) : (
                  <div className="flex items-center">
                    <div className="rounded-2xl rounded-bl-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-xs text-[var(--text-muted)] shadow-[var(--shadow-card)]">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--accent)]" />
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--accent)] [animation-delay:150ms]" />
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--accent)] [animation-delay:300ms]" />
                        <span className="ml-1">Thinking...</span>
                      </span>
                      {streamState.citations.length > 0 && (
                        <CitationChips citations={streamState.citations} />
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {streamState.escalateSuggested && activeConvId && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-4 py-3 text-xs text-[var(--text-primary)]">
                <span>{streamState.escalateSuggested}</span>
                <button
                  onClick={() => setEscalateOpen(true)}
                  className="rounded-xl bg-[var(--accent)] px-3.5 py-2 font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] transition-colors"
                >
                  Connect with ViralLens Specialist
                </button>
              </div>
            )}

            {errorMsg && (
              <div className="flex items-center gap-2 rounded-2xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-500">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div ref={bottomRef} />
          </div>
        </div>

        {/* Composer */}
        <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md sm:px-6 sm:py-4">
          <div
            className={cn(
              "mx-auto flex items-end gap-2 transition-all duration-200",
              contentWidthClass,
            )}
          >
            <textarea
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask anything about ViralLens services, solutions, or support..."
              className="max-h-36 min-h-[46px] flex-1 resize-none rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-3 text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none transition-colors"
            />
            {streamState.isStreaming ? (
              <button
                onClick={stopStream}
                className="flex h-[46px] items-center gap-1.5 rounded-2xl border border-rose-500/40 bg-rose-500/15 px-4 text-xs font-semibold text-rose-500 hover:bg-rose-500/25 transition-colors"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                Stop
              </button>
            ) : (
              <button
                onClick={() => void handleSend()}
                disabled={!input.trim()}
                className="flex h-[46px] items-center gap-1.5 rounded-2xl bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-40 transition-colors shadow-sm"
              >
                <Send className="h-4 w-4" />
                <span className="hidden sm:inline">Send</span>
              </button>
            )}
          </div>
          <p
            className={cn(
              "mx-auto mt-1.5 text-center text-[10px] text-[var(--text-muted)]",
              contentWidthClass,
            )}
          >
            ViralLens Customer Support • Answers are grounded in official
            ViralLens documentation
          </p>
        </div>
      </main>

      <EscalateDialog
        open={escalateOpen}
        conversationId={activeConvId}
        isGuest={!user}
        onClose={() => setEscalateOpen(false)}
        onEscalated={() => setEscalatedBanner(true)}
      />
    </div>
  );
}
