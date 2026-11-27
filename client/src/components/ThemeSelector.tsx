'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Moon, Palette, Sun } from 'lucide-react';
import { THEMES, useTheme } from '@/context/ThemeContext';
import { cn } from '@/lib/utils';

export function ThemeSelector() {
  const { theme, mode, setTheme, toggleMode } = useTheme();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const darkThemes = THEMES.filter((t) => t.mode === 'dark');
  const lightThemes = THEMES.filter((t) => t.mode === 'light');

  return (
    <div ref={containerRef} className="relative flex items-center gap-1">
      <button
        type="button"
        onClick={toggleMode}
        title={mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        aria-label="Toggle light or dark mode"
        className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] transition-colors"
      >
        {mode === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </button>

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="Choose color theme"
        aria-label="Choose color theme"
        aria-expanded={open}
        className={cn(
          'flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-medium transition-colors',
          open
            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--text-primary)]'
            : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]',
        )}
      >
        <Palette className="h-4 w-4 text-[var(--accent)]" />
        <span className="hidden md:inline">Theme</span>
      </button>

      {open && (
        <div className="absolute right-0 top-11 z-50 w-64 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 shadow-2xl">
          <div className="mb-2">
            <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Dark Themes
            </p>
            <div className="space-y-1">
              {darkThemes.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setTheme(opt.id);
                    setOpen(false);
                  }}
                  className={cn(
                    'flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-xs transition-colors',
                    theme === opt.id
                      ? 'bg-[var(--accent-soft)] font-semibold text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]',
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    <span
                      className="flex h-4 w-4 items-center justify-center rounded-full border border-white/20"
                      style={{ backgroundColor: opt.bgSwatch }}
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: opt.accentSwatch }}
                      />
                    </span>
                    {opt.name}
                  </span>
                  {theme === opt.id && <Check className="h-3.5 w-3.5 text-[var(--accent)]" />}
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-[var(--border-subtle)] pt-2">
            <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Light Themes
            </p>
            <div className="space-y-1">
              {lightThemes.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setTheme(opt.id);
                    setOpen(false);
                  }}
                  className={cn(
                    'flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-xs transition-colors',
                    theme === opt.id
                      ? 'bg-[var(--accent-soft)] font-semibold text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]',
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    <span
                      className="flex h-4 w-4 items-center justify-center rounded-full border border-black/15"
                      style={{ backgroundColor: opt.bgSwatch }}
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: opt.accentSwatch }}
                      />
                    </span>
                    {opt.name}
                  </span>
                  {theme === opt.id && <Check className="h-3.5 w-3.5 text-[var(--accent)]" />}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
