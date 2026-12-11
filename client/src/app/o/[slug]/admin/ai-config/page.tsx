'use client';

import { useEffect, useState } from 'react';
import { Loader2, Save, Sliders } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import type { AiConfigDto } from '@/types/api';
import { useOrg } from '@/context/OrgContext';
import { useAuth } from '@/context/AuthContext';

export default function AdminAiConfigPage() {
  const { base } = useOrg();
  const { user } = useAuth();
  const modelsLocked = !user?.canCreateOrgs;
  const [config, setConfig] = useState<AiConfigDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState('');

  useEffect(() => {
    apiFetch<{ config: AiConfigDto }>(`${base}/admin/ai-config`)
      .then((res) => setConfig(res.config))
      .finally(() => setLoading(false));
  }, [base]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!config) return;
    setSaving(true);
    setSavedBanner('');
    try {
      const res = await apiFetch<{ config: AiConfigDto }>(`${base}/admin/ai-config`, {
        method: 'PUT',
        body: JSON.stringify(config),
      });
      setConfig(res.config);
      setSavedBanner('AI & Guardrail configuration saved.');
    } finally {
      setSaving(false);
    }
  };

  if (loading || !config) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[var(--accent)]" />
      </div>
    );
  }

  const inputClass =
    'w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none';
  const labelClass = 'mb-1 block text-xs font-medium text-[var(--text-secondary)]';

  return (
    <div className="max-w-3xl">
      <div className="flex items-center gap-2">
        <Sliders className="h-5 w-5 text-[var(--accent)]" />
        <h1 className="text-xl font-bold text-[var(--text-primary)]">
          AI Models &amp; Guardrail Configuration
        </h1>
      </div>
      <p className="mt-1 text-xs text-[var(--text-muted)]">
        Live MongoDB overrides over root `.env` defaults. Switch Groq/OpenRouter models or tune
        RAG thresholds without redeploying.
      </p>

      <form
        onSubmit={handleSave}
        className="mt-6 space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-card)]"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelClass}>Primary Groq Model</label>
            <input
              value={config.primaryModel}
              readOnly={modelsLocked}
              onChange={(e) => setConfig({ ...config, primaryModel: e.target.value })}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Groq Scope Router Model</label>
            <input
              value={config.routerModel}
              readOnly={modelsLocked}
              onChange={(e) => setConfig({ ...config, routerModel: e.target.value })}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Groq Prompt Guard Model</label>
            <input
              value={config.guardModel}
              readOnly={modelsLocked}
              onChange={(e) => setConfig({ ...config, guardModel: e.target.value })}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>OpenRouter Fallback Model</label>
            <input
              value={config.fallbackModel}
              readOnly={modelsLocked}
              onChange={(e) => setConfig({ ...config, fallbackModel: e.target.value })}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>OpenRouter Secondary Model</label>
            <input
              value={config.secondaryFallbackModel}
              readOnly={modelsLocked}
              onChange={(e) => setConfig({ ...config, secondaryFallbackModel: e.target.value })}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Guardrail Strictness</label>
            <select
              value={config.guardrailStrictness}
              onChange={(e) =>
                setConfig({
                  ...config,
                  guardrailStrictness: e.target.value as 'strict' | 'balanced',
                })
              }
              className={inputClass}
            >
              <option value="strict">Strict (Recommended)</option>
              <option value="balanced">Balanced</option>
            </select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className={labelClass}>Temperature</label>
            <input
              type="number"
              step="0.05"
              min="0"
              max="1.5"
              value={config.temperature}
              onChange={(e) => setConfig({ ...config, temperature: Number(e.target.value) })}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>RAG Top-K</label>
            <input
              type="number"
              min="1"
              max="20"
              value={config.ragTopK}
              onChange={(e) => setConfig({ ...config, ragTopK: Number(e.target.value) })}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Score Threshold (0-1)</label>
            <input
              type="number"
              step="0.05"
              min="0"
              max="1"
              value={config.ragScoreThreshold}
              onChange={(e) =>
                setConfig({ ...config, ragScoreThreshold: Number(e.target.value) })
              }
              className={inputClass}
            />
          </div>
        </div>

        <div>
          <label className={labelClass}>Custom System Prompt Addendum (Optional)</label>
          <textarea
            rows={3}
            value={config.customSystemAddendum}
            onChange={(e) => setConfig({ ...config, customSystemAddendum: e.target.value })}
            placeholder="Additional support instructions..."
            className={inputClass}
          />
        </div>

        {savedBanner && (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-500">
            {savedBanner}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Saving...' : 'Save Configuration'}
          </button>
        </div>
      </form>
    </div>
  );
}
