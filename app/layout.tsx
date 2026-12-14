import type { Metadata, Viewport } from 'next'
import { Plus_Jakarta_Sans } from 'next/font/google'
import './globals.css'
import { ThemeProvider } from '@/context/ThemeContext'
import ThemeBackground from '@/components/ThemeBackground'
import Footer from '@/components/Footer'
import FocusModeButton from '@/components/FocusModeButton'
import { getBrowserSupabaseRuntimeConfig } from '@/lib/supabase/runtime-config'

const plusJakartaSans = Plus_Jakarta_Sans({ subsets: ['latin'], display: 'swap', variable: '--font-plus-jakarta-sans' })

// Runtime Supabase target is request-bound; allow this shared layout to render at request time.
export const instant = false

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
}

export const metadata: Metadata = {
  title: 'CBT SD NEGERI GETASAN',
  description: 'Platform Ujian CBT Interaktif SD Negeri Getasan',
  icons: { icon: '/logo-sd-getasan.png', shortcut: '/logo-sd-getasan.png', apple: '/logo-sd-getasan.png' },
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const browserConfig = await getBrowserSupabaseRuntimeConfig()
  const runtimeScript = 'window.__TKA_SUPABASE_CONFIG__ = ' +
    JSON.stringify(browserConfig).replace(/</g, '\\u003c') + ';'

  return (
    <html lang="id">
      <body className={plusJakartaSans.className + ' antialiased min-h-screen flex flex-col justify-between relative'}>
        <script dangerouslySetInnerHTML={{ __html: runtimeScript }} />
        <ThemeProvider>
          <ThemeBackground />
          <div className="relative z-10 flex-grow">{children}</div>
          <Footer />
          <FocusModeButton />
        </ThemeProvider>
      </body>
    </html>
  )
}