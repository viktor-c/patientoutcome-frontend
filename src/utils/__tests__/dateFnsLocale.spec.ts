import { describe, expect, it } from 'vitest'
import { de, enUS } from 'date-fns/locale'
import { getDateFnsLocale } from '@/utils/dateFnsLocale'

describe('getDateFnsLocale', () => {
  it('maps German i18n locales to date-fns German', () => {
    expect(getDateFnsLocale('de')).toBe(de)
    expect(getDateFnsLocale('de-DE')).toBe(de)
  })

  it('maps English and unknown locale codes to date-fns English', () => {
    expect(getDateFnsLocale('en')).toBe(enUS)
    expect(getDateFnsLocale('fr-FR')).toBe(enUS)
  })

  it('preserves date-fns locale objects', () => {
    expect(getDateFnsLocale(de)).toBe(de)
  })
})
