import { computed, defineComponent, h } from 'vue'
import { VueDatePicker as VueDatePickerBase } from '@vuepic/vue-datepicker'
import i18n from '@/plugins/i18n'
import { getDateFnsLocale } from '@/utils/dateFnsLocale'

const VueDatePicker = defineComponent({
  name: 'VueDatePicker',
  inheritAttrs: false,
  setup(_props, { attrs, slots }) {
    const i18nLocale = computed(() => i18n.global.locale.value)

    return () =>
      h(
        VueDatePickerBase,
        {
          locale: getDateFnsLocale(attrs.locale ?? i18nLocale.value),
          formats: attrs.formats ?? {
            weekDay: 'EEEEE',
            preview: "dd.MM.yyyy",
            input: "dd.MM.yyyy"
          },
          weekNumbers: attrs.weekNumbers ?? {
            type: "iso"
          },
          multiCalendars: attrs.multiCalendars ?? { solo: false, static: true, count: 3 },
          range: attrs.range ?? true,
          ...attrs,
        },
        slots,
      )
  },
})

export default VueDatePicker
