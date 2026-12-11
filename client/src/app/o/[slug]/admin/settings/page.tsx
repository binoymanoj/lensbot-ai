'use client';

import { OrgForm } from '@/components/OrgForm';
import { useOrg } from '@/context/OrgContext';
import { apiFetch } from '@/lib/api';
import type { OrganizationDto } from '@/types/api';

export default function OrgSettingsPage() {
  const { base, org, setOrg } = useOrg();

  return (
    <div className="max-w-xl">
      <h1 className="mb-5 text-xl font-bold text-[var(--text-primary)]">Help desk settings</h1>
      <OrgForm
        initial={org}
        submitLabel="Save settings"
        onSubmit={async (values) => {
          const res = await apiFetch<{ organization: OrganizationDto }>(`${base}/admin/settings`, {
            method: 'PUT',
            body: JSON.stringify(values),
          });
          setOrg(res.organization);
        }}
      />
    </div>
  );
}
