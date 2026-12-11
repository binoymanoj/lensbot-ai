'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowRight, Plus } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { apiFetch } from '@/lib/api';
import type { OrganizationSummary } from '@/types/api';

export default function DirectoryPage() {
  const { user } = useAuth();
  const [organizations, setOrganizations] = useState<OrganizationSummary[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch<{ organizations: OrganizationSummary[] }>('/orgs')
      .then((res) => setOrganizations(res.organizations))
      .catch(() => setError('Unable to reach the server. It may still be waking up; try again shortly.'));
  }, []);

  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">Help desks</h1>
      <p className="mt-2 text-sm text-[var(--text-muted)]">
        AI customer support grounded in each organization&apos;s own documentation.
      </p>

      {error && <p className="mt-6 text-sm text-rose-500">{error}</p>}
      {!organizations && !error && <p className="mt-6 text-sm text-[var(--text-muted)]">Loading...</p>}
      {organizations?.length === 0 && (
        <p className="mt-6 text-sm text-[var(--text-muted)]">No help desks yet.</p>
      )}

      <ul className="mt-6 grid gap-3 sm:grid-cols-2">
        {organizations?.map((org) => (
          <li key={org.slug}>
            <Link
              href={`/o/${org.slug}`}
              className="group block h-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 hover:border-[var(--accent)]/60"
            >
              <span className="flex items-center justify-between text-sm font-semibold text-[var(--text-primary)]">
                {org.name}
                <ArrowRight className="h-4 w-4 text-[var(--text-muted)] group-hover:text-[var(--accent)]" />
              </span>
              <span className="mt-1 block text-xs leading-relaxed text-[var(--text-muted)]">{org.description}</span>
            </Link>
          </li>
        ))}
      </ul>

      {user?.canCreateOrgs && (
        <Link
          href="/new"
          className="mt-6 inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 py-2 text-sm font-medium text-white"
        >
          <Plus className="h-4 w-4" /> New help desk
        </Link>
      )}
    </main>
  );
}
