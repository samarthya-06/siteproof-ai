'use client'

import {useSyncExternalStore} from 'react'
import {useTranslations} from 'next-intl'
import {Radio, Wifi, WifiOff} from 'lucide-react'

function subscribe(update: () => void) {
  window.addEventListener('online', update)
  window.addEventListener('offline', update)
  return () => {
    window.removeEventListener('online', update)
    window.removeEventListener('offline', update)
  }
}

export function Connectivity() {
  const t = useTranslations('shell')
  const online = useSyncExternalStore<boolean | null>(subscribe, () => navigator.onLine, () => null)
  const Icon = online === null ? Radio : online ? Wifi : WifiOff
  return (
    <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <span className="inline-flex items-center gap-2 font-semibold"><Icon size={16} aria-hidden />{t(online === null ? 'checking' : online ? 'online' : 'offline')}</span>
      <span className="text-muted">{t('hint')}</span>
    </div>
  )
}
