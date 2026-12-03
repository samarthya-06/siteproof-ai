import {createServerClient} from '@supabase/ssr'
import {cookies} from 'next/headers'
import {supabaseConfig} from './config'

export async function serverClient() {
  const config = supabaseConfig()
  if (!config) return null
  const jar = await cookies()

  return createServerClient(config.url, config.key, {
    cookieOptions: {secure: process.env.NODE_ENV === 'production'},
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (values) => {
        try {
          for (const {name, value, options} of values) jar.set(name, value, {...options, sameSite: 'lax'})
        } catch (error) {
          // Server components have a read-only cookie store; the proxy handles refresh there.
          if (!(error instanceof Error) || !error.message.includes('Cookies can only be modified')) throw error
        }
      },
    },
  })
}
