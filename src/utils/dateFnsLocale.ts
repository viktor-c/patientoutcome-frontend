import { de, enUS, type Locale } from 'date-fns/locale'

export const getDateFnsLocale = (locale: string | Locale | unknown): Locale => {
  if (typeof locale === 'object' && locale !== null) {
    return locale as Locale
  }

  if (typeof locale !== 'string') {
    return enUS
  }

  const normalizedLocale = locale.toLowerCase().split(/[-_]/)[0]
  return normalizedLocale === 'de' ? de : enUS
}
