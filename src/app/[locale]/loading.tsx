import {getTranslations} from 'next-intl/server'

export default async function Loading() {
  const t = await getTranslations('shell')
  return <p role="status" className="border-l-4 border-primary bg-surface p-4">{t('loading')}</p>
}
