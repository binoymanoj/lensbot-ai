'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { apiFetch } from '@/lib/api';
import type { OrganizationDto, StaffRole } from '@/types/api';

interface OrgContextValue {
  /** Path prefix shared by this organization's pages and API routes, e.g. `/o/docker`. */
  base: string | null;
  org: OrganizationDto | null;
  role: StaffRole | null;
  roleLoading: boolean;
  roleError: string;
  error: string;
  setOrg: (org: OrganizationDto) => void;
}

const OrgContext = createContext<OrgContextValue | null>(null);

export function OrgProvider({ children }: { children: React.ReactNode }) {
  const slug = usePathname().match(/^\/o\/([^/]+)/)?.[1]?.toLowerCase() ?? null;
  const base = slug ? `/o/${slug}` : null;
  const { user, loading: authLoading } = useAuth();
  const [loaded, setLoaded] = useState<{ base: string; org: OrganizationDto | null; error: string } | null>(null);
  const [membership, setMembership] = useState<{ key: string; role: StaffRole | null; error: string } | null>(null);

  useEffect(() => {
    if (!base) return;
    let active = true;
    apiFetch<{ organization: OrganizationDto }>(base)
      .then((res) => {
        if (active) setLoaded({ base, org: res.organization, error: '' });
      })
      .catch((err: unknown) => {
        if (active) setLoaded({ base, org: null, error: err instanceof Error ? err.message : 'Unable to load' });
      });
    return () => {
      active = false;
    };
  }, [base]);

  const membershipKey = base && user ? `${user.id}:${base}` : null;
  useEffect(() => {
    if (!membershipKey) return;
    let active = true;
    const path = membershipKey.slice(membershipKey.indexOf(':') + 1);
    apiFetch<{ role: StaffRole | null }>(`${path}/me`)
      .then((res) => {
        if (active) setMembership({ key: membershipKey, role: res.role, error: '' });
      })
      .catch(() => {
        if (active) setMembership({ key: membershipKey, role: null, error: 'Unable to check your access.' });
      });
    return () => {
      active = false;
    };
  }, [membershipKey]);

  const setOrg = useCallback(
    (org: OrganizationDto) => setLoaded({ base: `/o/${org.slug}`, org, error: '' }),
    [],
  );

  const current = loaded?.base === base ? loaded : null;
  const roleReady = membership?.key === membershipKey;

  return (
    <OrgContext.Provider
      value={{
        base,
        org: current?.org ?? null,
        error: current?.error ?? '',
        role: membershipKey && roleReady ? membership!.role : null,
        roleError: membershipKey && roleReady ? membership!.error : '',
        roleLoading: authLoading || Boolean(membershipKey && !roleReady),
        setOrg,
      }}
    >
      {children}
    </OrgContext.Provider>
  );
}

export function useOptionalOrg(): OrgContextValue {
  const value = useContext(OrgContext);
  if (!value) throw new Error('useOptionalOrg must be used within OrgProvider');
  return value;
}

/** For components under `/o/[slug]`, whose layout renders them only once the organization is loaded. */
export function useOrg() {
  const value = useOptionalOrg();
  if (!value.base || !value.org) throw new Error('useOrg must be used under /o/[slug]');
  return { ...value, base: value.base, org: value.org };
}
