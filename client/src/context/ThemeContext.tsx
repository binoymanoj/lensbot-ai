'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

export type ThemeId =
  | 'midnight-indigo'
  | 'emerald-slate'
  | 'amber-carbon'
  | 'crisp-daylight'
  | 'sage-paper'
  | 'warm-sand';

export interface ThemeOption {
  id: ThemeId;
  name: string;
  mode: 'dark' | 'light';
  bgSwatch: string;
  accentSwatch: string;
}

export const THEMES: ThemeOption[] = [
  {
    id: 'midnight-indigo',
    name: 'Midnight Indigo',
    mode: 'dark',
    bgSwatch: '#090b10',
    accentSwatch: '#6366f1',
  },
  {
    id: 'emerald-slate',
    name: 'Emerald Slate',
    mode: 'dark',
    bgSwatch: '#07110e',
    accentSwatch: '#10b981',
  },
  {
    id: 'amber-carbon',
    name: 'Amber Carbon',
    mode: 'dark',
    bgSwatch: '#0f0d0b',
    accentSwatch: '#f59e0b',
  },
  {
    id: 'crisp-daylight',
    name: 'Crisp Daylight',
    mode: 'light',
    bgSwatch: '#f8fafc',
    accentSwatch: '#4f46e5',
  },
  {
    id: 'sage-paper',
    name: 'Sage Paper',
    mode: 'light',
    bgSwatch: '#f3f8f6',
    accentSwatch: '#059669',
  },
  {
    id: 'warm-sand',
    name: 'Warm Sand',
    mode: 'light',
    bgSwatch: '#faf7f2',
    accentSwatch: '#d97706',
  },
];

const THEME_STORAGE_KEY = 'lensbot_theme';
const DEFAULT_THEME: ThemeId = 'midnight-indigo';

interface ThemeContextValue {
  theme: ThemeId;
  mode: 'dark' | 'light';
  setTheme: (next: ThemeId) => void;
  toggleMode: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function isValidTheme(value: string | null): value is ThemeId {
  return THEMES.some((t) => t.id === value);
}

function applyThemeAttribute(themeId: ThemeId) {
  const opt = THEMES.find((t) => t.id === themeId) ?? THEMES[0]!;
  const root = document.documentElement;
  root.setAttribute('data-theme', opt.id);
  root.classList.toggle('dark', opt.mode === 'dark');
  root.style.colorScheme = opt.mode;
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeId>(DEFAULT_THEME);

  useEffect(() => {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    const initial = isValidTheme(saved) ? saved : DEFAULT_THEME;
    applyThemeAttribute(initial);
    // Sync state asynchronously after reading localStorage
    queueMicrotask(() => setThemeState(initial));
  }, []);

  const setTheme = useCallback((next: ThemeId) => {
    setThemeState(next);
    localStorage.setItem(THEME_STORAGE_KEY, next);
    applyThemeAttribute(next);
  }, []);

  const currentOpt = THEMES.find((t) => t.id === theme) ?? THEMES[0]!;

  const toggleMode = useCallback(() => {
    const next: ThemeId = currentOpt.mode === 'dark' ? 'crisp-daylight' : 'midnight-indigo';
    setTheme(next);
  }, [currentOpt.mode, setTheme]);

  return (
    <ThemeContext.Provider value={{ theme, mode: currentOpt.mode, setTheme, toggleMode }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
