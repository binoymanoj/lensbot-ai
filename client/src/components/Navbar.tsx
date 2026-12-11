'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { LogOut, Menu, MessageSquare, ShieldCheck, Ticket, User, X } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { clientEnv } from '@/lib/env';
import { cn } from '@/lib/utils';
import { ThemeSelector } from './ThemeSelector';
import { useOptionalOrg } from '@/context/OrgContext';

export function Navbar() {
  const { user, logout, loading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const { base, org, role } = useOptionalOrg();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);

  const safeAvatarUrl = (() => {
    const raw = user?.avatarUrl?.trim();
    if (!raw || raw === failedAvatarUrl) return null;
    try {
      const parsed = new URL(raw);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? raw : null;
    } catch {
      return null;
    }
  })();

  const handleLogout = async () => {
    setMobileMenuOpen(false);
    await logout();
    router.push('/');
  };

  const isStaff = Boolean(base && role);
  const chatHref = !base ? '/' : user ? `${base}/chat` : base;
  const onChat = base ? pathname === base || pathname.startsWith(`${base}/chat`) : pathname === '/';

  const navLinkClass = (active: boolean) =>
    cn(
      'flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs sm:text-sm font-medium transition-colors',
      active
        ? 'border border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)]'
        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]',
    );

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--bg-glass)] backdrop-blur-md">
      <div className="mx-auto flex h-15 max-w-full items-center justify-between px-3 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5 group">
          <Image
            src="/logo.svg"
            alt="LensBot"
            width={34}
            height={34}
            className="rounded-lg transition-transform group-hover:scale-105"
          />
          <div>
            <span className="block text-sm font-semibold tracking-tight text-[var(--text-primary)]">
              {clientEnv.appName}
            </span>
            <span className="block text-[11px] text-[var(--text-muted)]">
              {org ? `${org.name} help desk` : 'Help desks'}
            </span>
          </div>
        </Link>

        {/* Desktop Nav */}
        <div className="flex items-center gap-2">
          <nav className="hidden sm:flex items-center gap-1.5">
            <Link
              href={chatHref}
              className={navLinkClass(onChat)}
            >
              <MessageSquare className="h-4 w-4" />
              <span>Support Chat</span>
            </Link>

            {user && base && (
              <Link href={`${base}/tickets`} className={navLinkClass(pathname.startsWith(`${base}/tickets`))}>
                <Ticket className="h-4 w-4" />
                <span>My Tickets</span>
              </Link>
            )}

            {isStaff && (
              <Link href={`${base}/admin`} className={navLinkClass(pathname.startsWith(`${base}/admin`))}>
                <ShieldCheck className="h-4 w-4" />
                <span>Admin</span>
              </Link>
            )}
          </nav>

          <ThemeSelector />

          {!loading && user ? (
            <div className="hidden sm:flex items-center gap-2 border-l border-[var(--border-subtle)] pl-2.5">
              <div className="hidden md:flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                {safeAvatarUrl ? (
                  <Image
                    src={safeAvatarUrl}
                    alt={user.name}
                    width={24}
                    height={24}
                    unoptimized
                    referrerPolicy="no-referrer"
                    onError={() => setFailedAvatarUrl(safeAvatarUrl)}
                    className="h-6 w-6 rounded-full border border-[var(--border-subtle)] object-cover"
                  />
                ) : (
                  <User className="h-3.5 w-3.5 text-[var(--accent)]" />
                )}
                <span className="max-w-[120px] truncate font-medium">{user.name}</span>
                <span className="rounded-md bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                  {role ?? 'customer'}
                </span>
              </div>
              <button
                onClick={handleLogout}
                title="Log out"
                className="flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] transition-colors"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Logout</span>
              </button>
            </div>
          ) : !loading ? (
            <div className="hidden sm:flex items-center gap-2 border-l border-[var(--border-subtle)] pl-2.5">
              <Link
                href="/login"
                className="rounded-xl px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] transition-colors"
              >
                Login
              </Link>
              <Link
                href="/signup"
                className="rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] transition-colors"
              >
                Sign Up
              </Link>
            </div>
          ) : null}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] sm:hidden"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown Navigation */}
      {mobileMenuOpen && (
        <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-3 space-y-1.5 sm:hidden">
          <Link
            href={chatHref}
            onClick={() => setMobileMenuOpen(false)}
            className={navLinkClass(onChat)}
          >
            <MessageSquare className="h-4 w-4" />
            Support Chat
          </Link>

          {user && base && (
            <Link
              href={`${base}/tickets`}
              onClick={() => setMobileMenuOpen(false)}
              className={navLinkClass(pathname.startsWith(`${base}/tickets`))}
            >
              <Ticket className="h-4 w-4" />
              My Tickets
            </Link>
          )}

          {isStaff && (
            <Link
              href={`${base}/admin`}
              onClick={() => setMobileMenuOpen(false)}
              className={navLinkClass(pathname.startsWith(`${base}/admin`))}
            >
              <ShieldCheck className="h-4 w-4" />
              Admin Portal
            </Link>
          )}

          {!loading && user ? (
            <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-2.5 mt-2">
              <span className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
                {safeAvatarUrl ? (
                  <Image
                    src={safeAvatarUrl}
                    alt={user.name}
                    width={24}
                    height={24}
                    unoptimized
                    referrerPolicy="no-referrer"
                    onError={() => setFailedAvatarUrl(safeAvatarUrl)}
                    className="h-6 w-6 rounded-full border border-[var(--border-subtle)] object-cover"
                  />
                ) : (
                  <User className="h-3.5 w-3.5 text-[var(--accent)]" />
                )}
                <span>
                  {user.name} ({role ?? 'customer'})
                </span>
              </span>
              <button
                onClick={handleLogout}
                className="flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)]"
              >
                <LogOut className="h-3.5 w-3.5" />
                Logout
              </button>
            </div>
          ) : !loading ? (
            <div className="grid grid-cols-2 gap-2 border-t border-[var(--border-subtle)] pt-2.5 mt-2">
              <Link
                href="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-2 text-center text-xs font-medium text-[var(--text-primary)]"
              >
                Login
              </Link>
              <Link
                href="/signup"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl bg-[var(--accent)] py-2 text-center text-xs font-semibold text-[var(--accent-fg)]"
              >
                Sign Up
              </Link>
            </div>
          ) : null}
        </div>
      )}
    </header>
  );
}
