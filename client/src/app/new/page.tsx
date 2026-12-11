'use client';

import { useRouter } from 'next/navigation';
import { OrgForm } from '@/components/OrgForm';
import { useAuth } from '@/context/AuthContext';
import { apiFetch } from '@/lib/api';
import type { OrganizationDto } from '@/types/api';

export default function NewOrgPage() {
  const router = useRouter();
  const { user, loading } = useAuth();

  if (loading) return null;
  if (!user?.canCreateOrgs) {
    return (
      <p className="p-10 text-center text-sm text-[var(--text-muted)]">
        Creating a help desk is limited to approved accounts.
      </p>
    );
  }

  return (
    <main className="mx-auto max-w-xl px-4 py-8">
      <h1 className="mb-5 text-xl font-bold text-[var(--text-primary)]">New help desk</h1>
      <OrgForm
        withSlug
        submitLabel="Create"
        onSubmit={async (values) => {
          const res = await apiFetch<{ organization: OrganizationDto }>('/orgs', {
            method: 'POST',
            body: JSON.stringify(values),
          });
          router.push(`/o/${res.organization.slug}/admin/kb`);
        }}
      />
    </main>
  );
}
