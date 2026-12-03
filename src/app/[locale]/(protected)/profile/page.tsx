import {getLocale, getTranslations} from 'next-intl/server'
import {signOut} from '@/app/auth-actions'
import {Button} from '@/components/ui/button'
import {LanguageLinks} from '@/components/worker/navigation'
import {requireEmployee} from '@/lib/supabase/access'

export default async function Profile() {
  const [{profile}, t, locale] = await Promise.all([requireEmployee(), getTranslations(), getLocale()])
  return (
    <div className="max-w-xl space-y-5">
      <h1 className="text-2xl font-semibold">{t('profile.title')}</h1>
      <div className="border border-line bg-surface p-4">
        <p className="text-xl font-semibold">{profile.display_name}</p>
        <p className="text-muted">{t('roles.' + profile.role)}</p>
      </div>
      <section className="border-y border-line py-4">
        <h2 className="mb-1 font-semibold">{t('profile.preferences')}</h2>
        <LanguageLinks />
      </section>
      <form action={signOut.bind(null, locale)}><Button type="submit">{t('auth.logout')}</Button></form>
    </div>
  )
}
