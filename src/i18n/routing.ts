import {defineRouting} from 'next-intl/routing'

export const routing = defineRouting({
  locales: ['en-IN', 'hi-IN', 'mr-IN'],
  defaultLocale: 'en-IN',
  localeCookie: {maxAge: 60 * 60 * 24 * 365},
})
