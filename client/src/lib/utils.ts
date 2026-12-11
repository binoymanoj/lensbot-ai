import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatRelativeDate(dateInput: string): string {
  const date = new Date(dateInput);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** The `?next=` path, accepted only when it resolves to this site. */
export function nextPath(fallback = '/'): string {
  const next = new URLSearchParams(window.location.search).get('next');
  if (!next) return fallback;
  const { origin, pathname, search, hash } = new URL(next, window.location.origin);
  if (origin !== window.location.origin || pathname.startsWith('//')) return fallback;
  return `${pathname}${search}${hash}`;
}
