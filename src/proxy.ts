import {createServerClient, type CookieOptions} from '@supabase/ssr'
import createMiddleware from 'next-intl/middleware'
import type {NextRequest} from 'next/server'
import {routing} from './i18n/routing'
import {supabaseConfig} from './lib/supabase/config'

const localeProxy = createMiddleware(routing)

export async function proxy(request: NextRequest) {
  const config = supabaseConfig()
  const cookies = new Map<string, {value: string; options: CookieOptions}>()
  if (config) {
    const supabase = createServerClient(config.url, config.key, {
      cookieOptions: {secure: process.env.NODE_ENV === 'production'},
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (updates) => {
          for (const {name, value, options} of updates) {
            request.cookies.set(name, value)
            cookies.set(name, {value, options})
          }
        },
      },
    })
    await supabase.auth.getUser()
  }

  const response = localeProxy(request)
  for (const [name, {value, options}] of cookies) response.cookies.set(name, value, {...options, sameSite: 'lax'})
  response.headers.set('Cache-Control', 'private, no-store')
  return response
}

export const config = {matcher: '/((?!api|_next|_vercel|.*\\..*).*)'}
