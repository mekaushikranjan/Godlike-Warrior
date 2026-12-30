import type { Metadata } from 'next';
import { Barlow_Condensed, Inter } from 'next/font/google';
import './globals.css';
import { Providers } from '@/components/providers';
import { Navbar } from '@/components/navbar';
import { AppShell } from '@/components/app-shell';

const barlow = Barlow_Condensed({
  subsets: ['latin'],
  weight: ['700', '800', '900'],
  style: ['normal', 'italic'],
  variable: '--font-display',
});

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-sans',
});

export const metadata: Metadata = {
  title: 'Godlike Warriors | India Esports Championship',
  description:
    'Join India’s multi-level esports championship — Campus Qualifiers to National Finals.',
  icons: {
    icon: '/images/logo.jpg',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${barlow.variable} ${inter.variable}`}>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: 'window.__name=window.__name||function(t){return t};',
          }}
        />
      </head>
      <body className="min-h-screen font-sans antialiased">
        <Providers>
          <AppShell navbar={<Navbar />}>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}
