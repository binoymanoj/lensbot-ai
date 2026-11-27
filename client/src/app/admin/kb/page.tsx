'use client';

import { useCallback, useEffect, useState } from 'react';
import { BookOpen, Loader2, Plus, RefreshCw, Trash2, Upload, X } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import type { KbCategory, KnowledgeDocumentDto } from '@/types/api';
import { cn, formatRelativeDate } from '@/lib/utils';

const CATEGORIES: Array<{ value: KbCategory; label: string }> = [
  { value: 'company', label: 'Company Overview' },
  { value: 'ai_tech', label: 'AI & Tech Solutions' },
  { value: 'ai_research', label: 'AI Research' },
  { value: 'marketing_growth', label: 'Marketing & Growth' },
  { value: 'creative_studio', label: 'AI Creative Studio' },
  { value: 'education', label: 'Education & Admissions' },
  { value: 'clinics_healthcare', label: 'Clinics & ABA Healthcare' },
  { value: 'geo_seo', label: 'GEO (AI Search)' },
  { value: 'careers', label: 'Careers (dev.virallens.com)' },
  { value: 'faq_support', label: 'FAQ & Support' },
];

export default function AdminKbPage() {
  const [docs, setDocs] = useState<KnowledgeDocumentDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [reindexing, setReindexing] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<KnowledgeDocumentDto | null>(null);
  const [statusMsg, setStatusMsg] = useState('');

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<KbCategory>('company');
  const [sourceUrl, setSourceUrl] = useState('https://virallens.com');
  const [content, setContent] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const fetchDocs = useCallback(async () => {
    try {
      const res = await apiFetch<{ documents: KnowledgeDocumentDto[] }>('/admin/kb');
      setDocs(res.documents);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiFetch<{ documents: KnowledgeDocumentDto[] }>('/admin/kb')
      .then((res) => {
        if (active) setDocs(res.documents);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const openCreateModal = () => {
    setEditingDoc(null);
    setTitle('');
    setCategory('company');
    setSourceUrl('https://virallens.com');
    setContent('');
    setFile(null);
    setModalOpen(true);
  };

  const openEditModal = (doc: KnowledgeDocumentDto) => {
    setEditingDoc(doc);
    setTitle(doc.title);
    setCategory(doc.category);
    setSourceUrl(doc.sourceUrl || 'https://virallens.com');
    setContent(doc.content);
    setFile(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg('');
    try {
      if (editingDoc) {
        await apiFetch(`/admin/kb/${editingDoc._id}`, {
          method: 'PUT',
          body: JSON.stringify({ title, category, sourceUrl, content }),
        });
      } else if (file) {
        const fd = new FormData();
        fd.append('file', file);
        if (title.trim()) fd.append('title', title.trim());
        fd.append('category', category);
        fd.append('sourceUrl', sourceUrl);
        await apiFetch('/admin/kb', { method: 'POST', body: fd });
      } else {
        await apiFetch('/admin/kb', {
          method: 'POST',
          body: JSON.stringify({ title, category, sourceUrl, content }),
        });
      }
      setModalOpen(false);
      await fetchDocs();
      setStatusMsg('Knowledge base document saved and synced.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to save document');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    await apiFetch(`/admin/kb/${id}`, { method: 'DELETE' });
    setDocs((prev) => prev.filter((d) => d._id !== id));
  };

  const handleReindexAll = async () => {
    setReindexing(true);
    setStatusMsg('');
    try {
      const res = await apiFetch<{ total: number; indexedCount: number; failedCount: number }>(
        '/admin/kb/reindex',
        { method: 'POST' },
      );
      await fetchDocs();
      setStatusMsg(
        `Re-index finished: ${res.indexedCount}/${res.total} indexed into Qdrant (${res.failedCount} failed).`,
      );
    } finally {
      setReindexing(false);
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-[var(--accent)]" />
            <h1 className="text-xl font-bold text-[var(--text-primary)]">
              Knowledge Base (MongoDB + Qdrant)
            </h1>
          </div>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Manage ViralLens documentation &amp; FAQs indexed for RAG retrieval.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleReindexAll}
            disabled={reindexing}
            className="flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-50"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', reindexing && 'animate-spin')} />
            Re-index All
          </button>
          <button
            onClick={openCreateModal}
            className="flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)]"
          >
            <Plus className="h-4 w-4" />
            Add Document
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="mt-4 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-4 py-2.5 text-xs text-[var(--text-primary)]">
          {statusMsg}
        </div>
      )}

      {loading ? (
        <div className="flex h-48 items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-[var(--accent)]" />
        </div>
      ) : (
        <div className="mt-6 space-y-3">
          {docs.map((doc) => (
            <div
              key={doc._id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)]"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">{doc.title}</h2>
                  <span className="rounded bg-[var(--bg-elevated)] px-2 py-0.5 text-[10px] uppercase text-[var(--text-secondary)]">
                    {doc.category}
                  </span>
                  <span
                    className={cn(
                      'rounded-full px-2 py-0.5 text-[10px] font-medium',
                      doc.status === 'indexed'
                        ? 'bg-emerald-500/20 text-emerald-500'
                        : doc.status === 'pending'
                          ? 'bg-amber-500/20 text-amber-500'
                          : 'bg-rose-500/20 text-rose-500',
                    )}
                  >
                    {doc.status} ({doc.chunkCount} chunks)
                  </span>
                </div>
                <p className="mt-1 truncate text-xs text-[var(--text-muted)]">
                  {doc.content.slice(0, 140)}...
                </p>
                {doc.errorMessage && (
                  <p className="mt-1 text-[11px] text-amber-500">{doc.errorMessage}</p>
                )}
              </div>

              <div className="flex items-center gap-2">
                <span className="hidden text-[11px] text-[var(--text-muted)] sm:inline">
                  {formatRelativeDate(doc.updatedAt)}
                </span>
                <button
                  onClick={() => openEditModal(doc)}
                  className="rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
                >
                  Edit
                </button>
                <button
                  onClick={() => void handleDelete(doc._id)}
                  className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-rose-500"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                {editingDoc ? 'Edit Knowledge Base Document' : 'Add Knowledge Base Document'}
              </h2>
              <button
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Title
                  </label>
                  <input
                    required={!file}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., ViralLens RAG Engineering"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as KbCategory)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Source URL
                </label>
                <input
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>

              {!editingDoc && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Optional File Upload (.md, .txt, .pdf)
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-elevated)]/60 px-3 py-2.5 text-xs text-[var(--text-secondary)] hover:border-[var(--accent)]">
                    <Upload className="h-4 w-4 text-[var(--accent)]" />
                    <span>
                      {file ? file.name : 'Choose .md, .txt, or .pdf file (or paste text below)'}
                    </span>
                    <input
                      type="file"
                      accept=".md,.txt,.pdf"
                      className="hidden"
                      onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                    />
                  </label>
                </div>
              )}

              {!file && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                    Markdown Content
                  </label>
                  <textarea
                    required
                    minLength={20}
                    rows={8}
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    placeholder="# Heading&#10;Write detailed ViralLens knowledge here..."
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-fg)] hover:bg-[var(--accent-hover)] disabled:opacity-50"
                >
                  {saving ? 'Indexing...' : 'Save & Index'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
