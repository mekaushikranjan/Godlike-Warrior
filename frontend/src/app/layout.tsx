import type { Metadata } from 'next';
import { Chakra_Petch, Russo_One } from 'next/font/google';
import './globals.css';
import { Providers } from '@/components/providers';
import { Navbar } from '@/components/navbar';
import { AppShell } from '@/components/app-shell';

const chakraPetch = Chakra_Petch({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  style: ['normal', 'italic'],
  variable: '--font-chakra',
});

const russoOne = Russo_One({
  subsets: ['latin'],
  weight: ['400'],
  variable: '--font-hero',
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
    <html lang="en" suppressHydrationWarning className={`${chakraPetch.variable} ${russoOne.variable} ${chakraPetch.className}`}>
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
