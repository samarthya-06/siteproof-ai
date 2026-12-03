'use client'

import {useTranslations} from 'next-intl'
import {Button} from '@/components/ui/button'

export default function ErrorPage() {
  const t = useTranslations('shell')
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">{t('error')}</h1>
      <Button type="button" onClick={() => window.location.reload()}>{t('reload')}</Button>
    </div>
  )
}
