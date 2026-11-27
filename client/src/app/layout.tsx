import type { Metadata } from 'next';
import { Navbar } from '@/components/Navbar';
import { AuthProvider } from '@/context/AuthContext';
import { ThemeProvider } from '@/context/ThemeContext';
import './globals.css';

export const metadata: Metadata = {
  title: 'ViralLens Support',
  description: 'Official AI customer support assistant for ViralLens (virallens.com).',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="midnight-indigo" className="dark" suppressHydrationWarning>
      <body className="min-h-dvh bg-[var(--bg-app)] text-[var(--text-primary)] antialiased">
        <ThemeProvider>
          <AuthProvider>
            <Navbar />
            {children}
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
