'use client';

import { clientEnv } from './env';
import type { UserDto } from '@/types/api';

const GUEST_STORAGE_KEY = 'lensbot_guest_session';

export function getOrCreateGuestSessionId(): string {
  if (typeof window === 'undefined') return '';
  let id = localStorage.getItem(GUEST_STORAGE_KEY);
  if (!id || id.length < 12) {
    id = `guest_${crypto.randomUUID().replace(/-/g, '')}`;
    localStorage.setItem(GUEST_STORAGE_KEY, id);
  }
  return id;
}

export function getStoredGuestSessionId(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(GUEST_STORAGE_KEY);
}

export function clearGuestSessionId(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(GUEST_STORAGE_KEY);
}

let inMemoryAccessToken: string | null = null;
let refreshPromise: Promise<string | null> | null = null;
let onAuthExpiredCallback: (() => void) | null = null;

export function setAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export function registerAuthExpiredHandler(cb: () => void): void {
  onAuthExpiredCallback = cb;
}

export async function refreshAccessToken(): Promise<{ token: string; user: UserDto } | null> {
  try {
    const res = await fetch(`${clientEnv.apiUrl}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'X-Requested-With': 'fetch' },
    });
    if (!res.ok) {
      inMemoryAccessToken = null;
      return null;
    }
    const data = (await res.json()) as { accessToken: string; user: UserDto };
    inMemoryAccessToken = data.accessToken;
    return { token: data.accessToken, user: data.user };
  } catch {
    return null;
  }
}

async function getRefreshedTokenSingleFlight(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = refreshAccessToken()
      .then((res) => res?.token ?? null)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { includeGuest?: boolean; skipAuthRefresh?: boolean } = {},
): Promise<T> {
  const { includeGuest = false, skipAuthRefresh = false, headers: customHeaders, ...rest } = options;

  const makeHeaders = (token: string | null): Headers => {
    const headers = new Headers(customHeaders);
    if (!(rest.body instanceof FormData) && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    } else if (includeGuest) {
      const guestId = getOrCreateGuestSessionId();
      if (guestId) headers.set('x-guest-session-id', guestId);
    }
    return headers;
  };

  let res = await fetch(`${clientEnv.apiUrl}${path}`, {
    ...rest,
    credentials: 'include',
    headers: makeHeaders(inMemoryAccessToken),
  });

  if (res.status === 401 && !skipAuthRefresh && inMemoryAccessToken) {
    const newToken = await getRefreshedTokenSingleFlight();
    if (newToken) {
      res = await fetch(`${clientEnv.apiUrl}${path}`, {
        ...rest,
        credentials: 'include',
        headers: makeHeaders(newToken),
      });
    } else {
      onAuthExpiredCallback?.();
    }
  }

  if (!res.ok) {
    const errBody = (await res.json().catch(() => null)) as {
      error?: { code?: string; message?: string };
    } | null;
    throw new ApiError(
      res.status,
      errBody?.error?.code ?? 'REQUEST_FAILED',
      errBody?.error?.message ?? `Request failed (${res.status})`,
    );
  }

  return (await res.json()) as T;
}
