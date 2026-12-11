'use client';

import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useOrg } from '@/context/OrgContext';
import { apiFetch } from '@/lib/api';
import type { MemberDto } from '@/types/api';

const FIELD =
  'rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--text-primary)]';

export default function MembersPage() {
  const { base } = useOrg();
  const [members, setMembers] = useState<MemberDto[]>([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'admin' | 'agent'>('agent');
  const [error, setError] = useState('');

  const apply = (request: Promise<{ members: MemberDto[] }>, onSuccess?: () => void) =>
    request
      .then((res) => {
        setMembers(res.members);
        setError('');
        onSuccess?.();
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Request failed'));

  useEffect(() => {
    apiFetch<{ members: MemberDto[] }>(`${base}/admin/members`)
      .then((res) => setMembers(res.members))
      .catch(() => setError('Unable to load members'));
  }, [base]);

  return (
    <div className="max-w-xl">
      <h1 className="text-xl font-bold text-[var(--text-primary)]">Staff</h1>
      <p className="mt-1 text-xs text-[var(--text-muted)]">
        Admins manage the knowledge base and settings. Agents answer tickets.
      </p>

      <form
        className="mt-4 flex flex-wrap gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void apply(
            apiFetch(`${base}/admin/members`, { method: 'POST', body: JSON.stringify({ email, role }) }),
            () => setEmail(''),
          );
        }}
      >
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email of an existing account" aria-label="Email" className={`${FIELD} min-w-0 flex-1`} />
        <select value={role} onChange={(e) => setRole(e.target.value as 'admin' | 'agent')} aria-label="Role" className={FIELD}>
          <option value="agent">Agent</option>
          <option value="admin">Admin</option>
        </select>
        <button type="submit" className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white">Add</button>
      </form>
      {error && <p className="mt-2 text-xs text-rose-500">{error}</p>}

      <ul className="mt-5 divide-y divide-[var(--border-subtle)] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        {members.map((member) => (
          <li key={member.userId} className="flex items-center justify-between gap-3 p-3 text-sm">
            <div className="min-w-0">
              <p className="truncate font-medium text-[var(--text-primary)]">{member.name}</p>
              <p className="truncate text-xs text-[var(--text-muted)]">{member.email}</p>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs capitalize text-[var(--text-muted)]">{member.role}</span>
              {member.role !== 'owner' && (
                <button aria-label={`Remove ${member.name}`} onClick={() => void apply(apiFetch(`${base}/admin/members/${member.userId}`, { method: 'DELETE' }))}>
                  <Trash2 className="h-4 w-4 text-[var(--text-muted)] hover:text-rose-500" />
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
