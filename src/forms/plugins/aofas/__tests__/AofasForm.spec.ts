import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import { createI18n } from 'vue-i18n'
import en from '@/locales/en'
import AofasForm from '../AofasForm.vue'
import { generateMockData } from '../scoring'

function mountComponent(props = {}) {
  const vuetify = createVuetify({ components, directives })
  const i18n = createI18n({
    legacy: false,
    locale: 'en',
    messages: { en },
  })

  return mount(AofasForm, {
    props: {
      modelValue: generateMockData(),
      locale: 'en',
      ...props,
    },
    global: {
      plugins: [vuetify, i18n],
    },
  })
}

function hasCompleteButton(wrapper: ReturnType<typeof mountComponent>) {
  return wrapper.findAll('button').some((button) => button.text().trim() === 'Complete')
}

describe('AofasForm', () => {
  it('shows the standard completion action when the form owns submission', () => {
    const wrapper = mountComponent()

    expect(hasCompleteButton(wrapper)).toBe(true)
  })

  it.each([
    ['review mode', { isReviewMode: true }],
    ['host-owned navigation', { hideNavigation: true }],
  ])('hides the standard completion action in %s', (_scenario, props) => {
    const wrapper = mountComponent(props)

    expect(hasCompleteButton(wrapper)).toBe(false)
  })
})
