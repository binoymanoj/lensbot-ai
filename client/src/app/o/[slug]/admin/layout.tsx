'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BarChart3,
  Settings,
  Users,
  BookOpen,
  Headphones,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  Sliders,
  Workflow,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/utils';
import { useOrg } from '@/context/OrgContext';

const ADMIN_COLLAPSED_KEY = 'lensbot_admin_sidebar_collapsed';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const { base, role, roleLoading, roleError } = useOrg();
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem(ADMIN_COLLAPSED_KEY) === 'true';
    queueMicrotask(() => setCollapsed(saved));
  }, []);

  useEffect(() => {
    if (!loading && !roleLoading && !roleError && !role) {
      router.replace(user ? base : `/login?next=${base}/admin`);
    }
  }, [base, loading, role, roleError, roleLoading, router, user]);

  const toggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem(ADMIN_COLLAPSED_KEY, String(next));
      return next;
    });
  };

  if (roleError) {
    return (
      <div className="p-10 text-center text-sm text-[var(--text-muted)]">
        <p>{roleError}</p>
        <button onClick={() => window.location.reload()} className="mt-3 text-[var(--accent)] hover:underline">
          Try again
        </button>
      </div>
    );
  }

  if (loading || roleLoading || !user || !role) {
    return (
      <div className="flex h-[calc(100dvh-3.75rem)] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[var(--accent)]" />
      </div>
    );
  }

  const navItems = [
    { href: '/admin', label: 'Analytics', icon: BarChart3, roles: ['owner', 'admin', 'agent'] },
    { href: '/admin/tickets', label: 'Ticket Inbox', icon: Headphones, roles: ['owner', 'admin', 'agent'] },
    { href: '/admin/traces', label: 'LLM Traces', icon: Workflow, roles: ['owner', 'admin'] },
    { href: '/admin/kb', label: 'Knowledge Base', icon: BookOpen, roles: ['owner', 'admin'] },
    { href: '/admin/ai-config', label: 'AI & Guardrails', icon: Sliders, roles: ['owner', 'admin'] },
    { href: '/admin/members', label: 'Staff', icon: Users, roles: ['owner', 'admin'] },
    { href: '/admin/settings', label: 'Settings', icon: Settings, roles: ['owner', 'admin'] },
  ].filter((item) => item.roles.includes(role))
    .map((item) => ({ ...item, href: `${base}${item.href}` }));

  return (
    <div className="flex min-h-[calc(100dvh-3.75rem)] w-full flex-col md:flex-row bg-[var(--bg-app)]">
      <aside
        className={cn(
          'w-full border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 md:border-b-0 md:border-r md:p-3 transition-all',
          collapsed ? 'md:w-16' : 'md:w-60',
        )}
      >
        <div className="mb-2 flex items-center justify-between px-1">
          {!collapsed && (
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              LensBot Portal
            </p>
          )}
          <button
            type="button"
            onClick={toggleCollapse}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden md:flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </div>

        <nav className="flex flex-row gap-1.5 overflow-x-auto pb-1 md:flex-col md:pb-0">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                title={item.label}
                className={cn(
                  'flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors',
                  collapsed && 'md:justify-center md:px-2',
                  active
                    ? 'border border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]',
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span>{item.label}</span>}
              </Link>
            );
          })}
        </nav>
      </aside>
      <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
    </div>
  );
}
