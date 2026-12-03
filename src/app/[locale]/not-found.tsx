import {getTranslations} from 'next-intl/server'
import {Button} from '@/components/ui/button'
import {Link} from '@/i18n/navigation'

export default async function NotFound() {
  const t = await getTranslations('shell')
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">{t('missing')}</h1>
      <Button asChild><Link href="/">{t('backHome')}</Link></Button>
    </div>
  )
}
