import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import VueDatePicker from '@/plugins/vueDatePicker'
import { VueDatePicker as VueDatePickerBase } from '@vuepic/vue-datepicker'

describe('VueDatePicker locale wrapper', () => {
  it('passes caller-provided date picker props through unchanged', async () => {
    const wrapper = mount(VueDatePicker, {
      attachTo: document.body,
      props: {
        modelValue: null,
        weekStart: 1,
        weekNumbers: { type: 'local' },
        format: 'dd.MM.yyyy',
      },
    })

    const basePicker = wrapper.findComponent(VueDatePickerBase)
    expect(basePicker.props('weekStart')).toBe(1)
    expect(basePicker.props('weekNumbers')).toEqual({ type: 'local' })

    await wrapper.find('input').trigger('click')
    await flushPromises()
    expect(wrapper.find('input').exists()).toBe(true)
    wrapper.unmount()
  })
})
