import './layers.css'
import '@astryxdesign/core/reset.css'
import '@astryxdesign/core/astryx.css'
import '../theme/livio.css'
import './globals.css'
import localFont from 'next/font/local'
import { AuthProvider } from '../context/AuthContext'
import { FinanceProvider } from '../context/FinanceContext'
import { ThemeProvider } from '../context/ThemeContext'
import { themeScript } from '../theme/script'
import ServiceWorkerRegistrar from '../components/ServiceWorkerRegistrar'

// The font file lives in the repo (Plus Jakarta Sans, variable, OFL licence).
// next/font/google fetched it from Google on every build, and a change in what
// Google returned was enough to fail the deploy.
const jakarta = localFont({
  src: './fonts/PlusJakartaSans-latin.woff2',
  weight: '200 800',
  style: 'normal',
  display: 'swap',
  variable: '--font-jakarta',
})

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://livio.rishanto.com'

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'Livio — Money & Growth',
    template: '%s · Livio',
  },
  description:
    'One place for your money and your growth — expenses, budgets, habits, goals and tomorrow’s plan.',
  applicationName: 'Livio',
  manifest: '/site.webmanifest',
  icons: {
    icon: [
      { url: '/icons/favicon-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/icon.svg', type: 'image/svg+xml' },
    ],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180' }],
  },
  // Without this iOS shows a page screenshot instead of the icon and never
  // launches fullscreen from the Home Screen.
  appleWebApp: {
    capable: true,
    title: 'Livio',
    statusBarStyle: 'black-translucent',
  },
  formatDetection: { telephone: false },
  openGraph: {
    type: 'website',
    siteName: 'Livio',
    title: 'Livio — Money & Growth',
    description:
      'One place for your money and your growth — expenses, budgets, habits, goals and tomorrow’s plan.',
    url: SITE_URL,
    images: [{ url: '/icons/icon-512.png', width: 512, height: 512, alt: 'Livio' }],
  },
  twitter: {
    card: 'summary',
    title: 'Livio — Money & Growth',
    description: 'Track money, habits, goals and your daily plan in one place.',
    images: ['/icons/icon-512.png'],
  },
}

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#171a22' },
  ],
  viewportFit: 'cover',
}

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={jakarta.variable} data-astryx-theme="livio" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
      <body>
        <ThemeProvider>
          <AuthProvider>
            <FinanceProvider>
              <ServiceWorkerRegistrar />
              {children}
            </FinanceProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
