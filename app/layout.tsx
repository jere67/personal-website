import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import { Analytics } from '@vercel/analytics/next';
import './globals.css';

// Clash Display and Switzer: Fontshare free licence. B612 Mono: SIL Open Font License.
const display = localFont({
  variable: '--font-display',
  src: [
    { path: './fonts/clash-display-500.woff2', weight: '500', style: 'normal' },
    { path: './fonts/clash-display-600.woff2', weight: '600', style: 'normal' },
  ],
});
const body = localFont({
  variable: '--font-body',
  src: [
    { path: './fonts/switzer-400.woff2', weight: '400', style: 'normal' },
    { path: './fonts/switzer-500.woff2', weight: '500', style: 'normal' },
  ],
});
const mono = localFont({ variable: '--font-mono', src: './fonts/b612-mono-400.woff2', weight: '400', style: 'normal' });

// Content-dependent metadata (title, description, metadataBase) comes from the (site) layout and the 404 page, so the
// editor (/edit) does not read the content to render: it must work when the content cannot be read.
export const metadata: Metadata = { icons: { icon: '/icon.png' } };

export const viewport: Viewport = { themeColor: '#05070a', colorScheme: 'dark' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The pre-paint script and the scene engine set attributes on <html> that React does not render.
    <html lang="en" className={`${display.variable} ${body.variable} ${mono.variable}`} suppressHydrationWarning>
      <body>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
