'use client';

import { useState } from 'react';
import type { OrganizationDto } from '@/types/api';

const FIELD =
  'mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--text-primary)]';

const TEXT_FIELDS = [
  ['name', 'Organization name', 80],
  ['assistantName', 'Assistant name', 60],
  ['website', 'Website URL', 300],
  ['docsUrl', 'Documentation URL', 300],
] as const;

const LIST_FIELDS = [
  ['topics', 'Topics in scope', 12],
  ['promptStarters', 'Welcome screen questions', 4],
  ['greetingChips', 'Suggestions after a greeting', 3],
  ['recoveryChips', 'Suggestions after an off-topic question', 3],
] as const;

export function OrgForm({
  initial,
  withSlug = false,
  submitLabel,
  onSubmit,
}: {
  initial?: OrganizationDto;
  withSlug?: boolean;
  submitLabel: string;
  onSubmit: (values: Record<string, unknown>) => Promise<void>;
}) {
  const [status, setStatus] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const read = (key: string) => String(data.get(key) ?? '').trim();
    const values: Record<string, unknown> = { description: read('description') };
    if (withSlug) values.slug = read('slug');
    for (const [key] of TEXT_FIELDS) values[key] = read(key);
    values.assistantName ||= 'LensBot';
    for (const [key] of LIST_FIELDS) {
      values[key] = read(key).split('\n').map((line) => line.trim()).filter(Boolean);
    }

    setSaving(true);
    setStatus('');
    try {
      await onSubmit(values);
      setStatus('Saved.');
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Unable to save');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 text-xs font-medium text-[var(--text-secondary)]">
      {withSlug && (
        <label className="block">
          Address (/o/...)
          <input name="slug" required pattern="[a-z0-9][a-z0-9\-]{1,38}[a-z0-9]" placeholder="acme" className={FIELD} />
        </label>
      )}
      {TEXT_FIELDS.map(([key, label, max]) => (
        <label key={key} className="block">
          {label}
          <input name={key} required={key === 'name'} maxLength={max} defaultValue={initial?.[key] ?? ''} className={FIELD} />
        </label>
      ))}
      <label className="block">
        Description (the assistant uses this to judge what is in scope)
        <textarea name="description" rows={3} maxLength={600} defaultValue={initial?.description ?? ''} className={FIELD} />
      </label>
      {LIST_FIELDS.map(([key, label, max]) => (
        <label key={key} className="block">
          {label} (one per line, up to {max})
          <textarea name={key} rows={Math.min(max, 5)} defaultValue={initial?.[key].join('\n') ?? ''} className={FIELD} />
        </label>
      ))}
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={saving}
          className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
        >
          {saving ? 'Saving...' : submitLabel}
        </button>
        <span role="status" className="text-[var(--text-muted)]">{status}</span>
      </div>
    </form>
  );
}
