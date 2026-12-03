import type {ReactNode} from 'react'
import type {Viewport} from 'next'
import {notFound} from 'next/navigation'
import {hasLocale, NextIntlClientProvider} from 'next-intl'
import {getMessages, getTranslations, setRequestLocale} from 'next-intl/server'
import {ShieldCheck} from 'lucide-react'
import {routing} from '@/i18n/routing'
import {Link} from '@/i18n/navigation'
import {Connectivity} from '@/components/worker/connectivity'
import {LanguageLinks} from '@/components/worker/navigation'
import '@fontsource/ibm-plex-sans/latin-400.css'
import '@fontsource/ibm-plex-sans/latin-600.css'
import '@fontsource/noto-sans-devanagari/devanagari-400.css'
import '@fontsource/noto-sans-devanagari/devanagari-600.css'
import '../globals.css'

export const metadata = {title: 'SiteProof AI'}
export const viewport: Viewport = {viewportFit: 'cover'}

export default async function Layout({children, params}: {children: ReactNode; params: Promise<{locale: string}>}) {
  const {locale} = await params
  if (!hasLocale(routing.locales, locale)) notFound()
  setRequestLocale(locale)
  const [t, messages] = await Promise.all([getTranslations(), getMessages()])
  const {nav, shell, workflow, category, priority, media, ai} = messages

  return (
    <html lang={locale}>
      <body>
        <NextIntlClientProvider messages={{nav, shell, workflow, category, priority, media, ai}}>
          <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-20 focus:bg-white focus:p-3">{t('nav.skip')}</a>
          <header className="border-b border-line">
            <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-x-4 px-4 py-1 md:px-6">
              <Link href="/" className="inline-flex min-h-12 items-center gap-2 text-lg font-semibold">
                <span className="grid size-8 place-items-center rounded-sm bg-primary text-white"><ShieldCheck size={20} aria-hidden /></span>
                SiteProof AI
              </Link>
              <LanguageLinks />
            </div>
            <div className="border-t border-line bg-surface">
              <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2 md:px-6">
                <Connectivity />
              </div>
            </div>
          </header>
          <main id="main" tabIndex={-1} className="mx-auto max-w-4xl px-4 pt-6 md:px-6 md:pb-12 md:pt-8">{children}</main>
        </NextIntlClientProvider>
      </body>
    </html>
  )
}
