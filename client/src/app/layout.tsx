import type { Metadata } from 'next';
import { Navbar } from '@/components/Navbar';
import { OrgProvider } from '@/context/OrgContext';
import { AuthProvider } from '@/context/AuthContext';
import { ThemeProvider } from '@/context/ThemeContext';
import './globals.css';

export const metadata: Metadata = {
  title: 'LensBot Support',
  description: 'AI customer support assistant grounded in product documentation.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="midnight-indigo" className="dark" suppressHydrationWarning>
      <body className="min-h-dvh bg-[var(--bg-app)] text-[var(--text-primary)] antialiased">
        <ThemeProvider>
          <AuthProvider>
            <OrgProvider>
              <Navbar />
              {children}
            </OrgProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
