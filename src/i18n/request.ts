import {hasLocale} from 'next-intl'
import {getRequestConfig} from 'next-intl/server'
import {routing} from './routing'

const messages = {
  'en-IN': () => import('../messages/en-IN.json'),
  'hi-IN': () => import('../messages/hi-IN.json'),
  'mr-IN': () => import('../messages/mr-IN.json'),
}

export default getRequestConfig(async ({requestLocale}) => {
  const requested = await requestLocale
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale
  return {locale, messages: (await messages[locale]()).default, timeZone: 'Asia/Kolkata'}
})
