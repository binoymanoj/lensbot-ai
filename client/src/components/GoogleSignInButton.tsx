'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Script from 'next/script';
import { useTheme } from '@/context/ThemeContext';
import { clientEnv } from '@/lib/env';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (options: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
            auto_select?: boolean;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
              type?: 'standard' | 'icon';
              theme?: 'outline' | 'filled_blue' | 'filled_black';
              size?: 'large' | 'medium' | 'small';
              text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
              shape?: 'rectangular' | 'pill' | 'circle' | 'square';
              width?: number;
            },
          ) => void;
        };
      };
    };
  }
}

interface GoogleSignInButtonProps {
  text?: 'signin_with' | 'signup_with' | 'continue_with';
  onCredential: (credential: string) => Promise<void> | void;
  onError?: (message: string) => void;
}

export function GoogleSignInButton({
  text = 'continue_with',
  onCredential,
  onError,
}: GoogleSignInButtonProps) {
  const { mode } = useTheme();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const onCredentialRef = useRef(onCredential);
  const onErrorRef = useRef(onError);
  const [scriptLoaded, setScriptLoaded] = useState(false);

  useEffect(() => {
    onCredentialRef.current = onCredential;
    onErrorRef.current = onError;
  }, [onCredential, onError]);

  const renderGoogleButton = useCallback(() => {
    const clientId = clientEnv.googleClientId;
    const gsi = window.google?.accounts?.id;
    const target = containerRef.current;
    if (!clientId || !gsi || !target) return;

    target.innerHTML = '';
    gsi.initialize({
      client_id: clientId,
      callback: (response) => {
        if (!response.credential) {
          onErrorRef.current?.('Google Sign-In did not return a valid credential.');
          return;
        }
        Promise.resolve(onCredentialRef.current(response.credential)).catch((err: unknown) => {
          onErrorRef.current?.(err instanceof Error ? err.message : 'Google Sign-In failed');
        });
      },
      auto_select: false,
    });

    const width = Math.min(360, Math.max(240, target.clientWidth || 340));
    gsi.renderButton(target, {
      type: 'standard',
      theme: mode === 'dark' ? 'filled_black' : 'outline',
      size: 'large',
      text,
      shape: 'pill',
      width,
    });

    // Prevent browsers on dark themes from painting an opaque white canvas behind Google's light-scheme iframe
    const renderedIframe = target.querySelector('iframe');
    if (renderedIframe) {
      renderedIframe.style.colorScheme = 'light';
    }
  }, [mode, text]);

  useEffect(() => {
    if (!clientEnv.googleClientId) return;
    if (window.google?.accounts?.id) {
      renderGoogleButton();
    }
  }, [renderGoogleButton, scriptLoaded]);

  if (!clientEnv.googleClientId) {
    return null;
  }

  return (
    <div className="space-y-4">
      <Script
        src="https://accounts.google.com/gsi/client"
        strategy="afterInteractive"
        onLoad={() => setScriptLoaded(true)}
      />

      <div className="relative flex items-center justify-center">
        <div className="h-px w-full bg-[var(--border-subtle)]" />
        <span className="shrink-0 bg-[var(--bg-surface)] px-3 text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
          or
        </span>
        <div className="h-px w-full bg-[var(--border-subtle)]" />
      </div>

      <div
        ref={containerRef}
        style={{ colorScheme: 'light' }}
        className="flex min-h-[44px] w-full justify-center [color-scheme:light] [&>iframe]:[color-scheme:light]"
      />
    </div>
  );
}
