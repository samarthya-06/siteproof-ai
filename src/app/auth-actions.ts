'use server'

import {hasLocale} from 'next-intl'
import {redirect} from 'next/navigation'
import {z} from 'zod'
import {routing} from '@/i18n/routing'
import {serverClient} from '@/lib/supabase/server'

const credentials = z.object({
  email: z.email().max(254),
  password: z.string().min(1).max(256),
})

function localRoot(locale: string) {
  return '/' + (hasLocale(routing.locales, locale) ? locale : routing.defaultLocale)
}

export async function signIn(locale: string, form: FormData) {
  const root = localRoot(locale)
  const input = credentials.safeParse({email: form.get('email'), password: form.get('password')})
  if (!input.success) redirect(root + '/login?error=invalid')
  const client = await serverClient()
  if (!client) redirect(root + '/login?error=unavailable')
  const {error} = await client.auth.signInWithPassword(input.data)
  if (error) redirect(root + '/login?error=' + (error.code === 'invalid_credentials' ? 'invalid' : 'unavailable'))
  redirect(root)
}

export async function signOut(locale: string) {
  const client = await serverClient()
  const response = await client?.auth.signOut({scope: 'local'})
  redirect(localRoot(locale) + '/login' + (response?.error ? '?error=unavailable' : ''))
}
