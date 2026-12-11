'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  apiFetch,
  clearGuestSessionId,
  getStoredGuestSessionId,
  refreshAccessToken,
  registerAuthExpiredHandler,
  setAccessToken,
} from '@/lib/api';
import type { UserDto } from '@/types/api';

interface AuthContextValue {
  user: UserDto | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<UserDto>;
  loginWithGoogle: (credential: string) => Promise<UserDto>;
  signup: (name: string, email: string, password: string) => Promise<UserDto>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserDto | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    registerAuthExpiredHandler(() => {
      setAccessToken(null);
      setUser(null);
    });

    refreshAccessToken()
      .then((res) => {
        if (res) {
          setAccessToken(res.token);
          setUser(res.user);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const guestSessionId = getStoredGuestSessionId() ?? undefined;
    const res = await apiFetch<{ user: UserDto; accessToken: string }>('/auth/login', {
      method: 'POST',
      skipAuthRefresh: true,
      body: JSON.stringify({ email, password, guestSessionId }),
    });
    setAccessToken(res.accessToken);
    setUser(res.user);
    if (guestSessionId) clearGuestSessionId();
    return res.user;
  }, []);

  const loginWithGoogle = useCallback(async (credential: string) => {
    const guestSessionId = getStoredGuestSessionId() ?? undefined;
    const res = await apiFetch<{ user: UserDto; accessToken: string }>('/auth/google', {
      method: 'POST',
      skipAuthRefresh: true,
      body: JSON.stringify({ credential, guestSessionId }),
    });
    setAccessToken(res.accessToken);
    setUser(res.user);
    if (guestSessionId) clearGuestSessionId();
    return res.user;
  }, []);

  const signup = useCallback(async (name: string, email: string, password: string) => {
    const guestSessionId = getStoredGuestSessionId() ?? undefined;
    const res = await apiFetch<{ user: UserDto; accessToken: string }>('/auth/signup', {
      method: 'POST',
      skipAuthRefresh: true,
      body: JSON.stringify({ name, email, password, guestSessionId }),
    });
    setAccessToken(res.accessToken);
    setUser(res.user);
    if (guestSessionId) clearGuestSessionId();
    return res.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiFetch('/auth/logout', {
        method: 'POST',
        skipAuthRefresh: true,
        headers: { 'X-Requested-With': 'fetch' },
      });
    } finally {
      setAccessToken(null);
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, loginWithGoogle, signup, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
