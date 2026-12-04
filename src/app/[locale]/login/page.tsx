import {getLocale, getTranslations} from 'next-intl/server'
import {redirect} from 'next/navigation'
import {signIn, signOut} from '@/app/auth-actions'
import {Button} from '@/components/ui/button'
import {field} from '@/components/workflow/fields'
import {getAccess} from '@/lib/supabase/access'
import {supabaseConfig} from '@/lib/supabase/config'

export default async function Login({searchParams}: {searchParams: Promise<{error?: string}>}) {
  const [t, locale, query, access] = await Promise.all([getTranslations('auth'), getLocale(), searchParams, getAccess()])
  if (access.status === 'active' && query.error !== 'unavailable') redirect('/' + locale)
  const configured = supabaseConfig()
  const message = access.status === 'inactive' ? 'inactive'
    : !configured || access.status === 'unavailable' || query.error === 'unavailable' ? 'unavailable'
    : query.error === 'invalid' ? 'invalid' : null

  return (
    <section className="sign-in mx-auto my-6 max-w-md space-y-5 border border-line p-4 sm:my-12 sm:p-8">
      <h1 className="text-2xl font-semibold">{t('title')}</h1>
      <p className="text-muted">{t('intro')}</p>
      {message && <p role="alert" className="border-l-4 border-amber-600 bg-amber-50 p-3">{t(message)}</p>}
      {access.status === 'inactive' || access.status === 'active' ? (
        <form action={signOut.bind(null, locale)}><Button type="submit">{t('logout')}</Button></form>
      ) : (
        <form action={signIn.bind(null, locale)} className="space-y-4">
          <div><label htmlFor="email" className="font-semibold">{t('email')}</label>
            <input id="email" name="email" type="email" autoComplete="username" required maxLength={254} className={field} /></div>
          <div><label htmlFor="password" className="font-semibold">{t('password')}</label>
            <input id="password" name="password" type="password" autoComplete="current-password" required maxLength={256} className={field} /></div>
          <Button type="submit" disabled={!configured} className="w-full">{t('submit')}</Button>
        </form>
      )}
    </section>
  )
}
