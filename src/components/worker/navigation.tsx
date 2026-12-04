'use client'

import {useLocale, useTranslations} from 'next-intl'
import {BarChart3, BriefcaseBusiness, ClipboardList, House, Languages, UserRound} from 'lucide-react'
import {Link, usePathname} from '@/i18n/navigation'
import {cn} from '@/lib/utils'

const navigation = [
  {href: '/', key: 'home', icon: House},
  {href: '/reports', key: 'reports', icon: ClipboardList},
  {href: '/work', key: 'work', icon: BriefcaseBusiness},
  {href: '/profile', key: 'profile', icon: UserRound},
] as const

export function WorkerNavigation({worker, dashboard}: {worker: boolean; dashboard: boolean}) {
  const path = usePathname()
  const t = useTranslations('nav')
  const base = worker ? navigation : navigation.filter(({key}) => key === 'home' || key === 'profile')
  const items = dashboard ? [...base.slice(0, -1), {href: '/dashboard', key: 'dashboard', icon: BarChart3}, ...base.slice(-1)] : base

  return (
    <nav aria-label={t('label')} className="worker-nav fixed inset-x-0 bottom-0 z-10 border-t border-line bg-white lg:sticky lg:top-0 lg:self-start lg:border-0 lg:py-9 lg:pr-4">
      <ul className={cn("mx-auto grid max-w-4xl lg:grid-cols-1 lg:gap-1", worker ? dashboard ? "grid-cols-5" : "grid-cols-4" : dashboard ? "grid-cols-3" : "grid-cols-2")}>
        {items.map(({href, key, icon: Icon}) => {
          const current = path === href || (href !== '/' && path.startsWith(href + '/'))
          return (
            <li key={href}>
              <Link href={href} aria-current={path === href ? 'page' : current ? 'location' : undefined}
                className={cn('flex min-h-14 items-center justify-center gap-1 border-t-2 border-transparent px-1 py-1.5 text-center text-sm leading-snug lg:min-h-12 lg:justify-start lg:gap-3 lg:border-l-2 lg:border-t-0 lg:px-3 max-lg:flex-col', current ? 'border-t-primary bg-[#edf5ff] lg:border-l-primary font-semibold text-primary' : 'text-muted hover:bg-surface')}>
                <Icon size={20} aria-hidden />
                <span>{t(key)}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

const languages = {'en-IN': 'English', 'hi-IN': 'हिन्दी', 'mr-IN': 'मराठी'} as const

export function LanguageLinks() {
  const path = usePathname()
  const activeLocale = useLocale()
  const t = useTranslations('shell')

  return (
    <nav aria-label={t('language')} className="flex flex-wrap items-center gap-1">
      <Languages className="mr-1 text-muted" size={20} aria-hidden />
      {Object.entries(languages).map(([locale, label]) => (
        <Link key={locale} href={path} locale={locale} hrefLang={locale} lang={locale}
          aria-current={activeLocale === locale ? 'true' : undefined}
          className={cn('inline-flex min-h-12 min-w-12 items-center justify-center px-2 text-sm', activeLocale === locale ? 'bg-[#edf5ff] font-semibold text-primary' : 'text-muted hover:bg-surface')}>
          {label}
        </Link>
      ))}
    </nav>
  )
}
