<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useDateFormat } from '@/composables/useDateFormat'
import type { ApiConsultation, ApiConsultationForm } from '@/types'
import ConsultationFormSummaryCard from '@/components/consultation/ConsultationFormSummaryCard.vue'

defineProps<{
  previousConsultations: ApiConsultation[]
}>()

const emit = defineEmits<{
  'open-consultation': [consultationId: string | null | undefined]
  'open-form': [formId: string]
  'open-feedback': [form: ApiConsultationForm]
}>()

const { t } = useI18n()
const { formatLocalizedCustomDate } = useDateFormat()

const safeFormatDate = (date: string | null | undefined, format: string = 'DD.MM.YYYY HH:mm'): string => {
  if (!date) return t('common.notAvailable')
  return formatLocalizedCustomDate(date, format)
}
</script>

<template>
  <v-card v-if="previousConsultations.length">
    <v-card-title>
      <v-icon class="me-2">mdi-history</v-icon>
      {{ $t('consultationOverview.previousConsultations') }}
    </v-card-title>
    <v-card-text>
      <v-expansion-panels variant="accordion">
        <v-expansion-panel
          v-for="(prevConsultation, index) in previousConsultations"
          :key="prevConsultation.id || `consultation-${index}`">
          <v-expansion-panel-title>
            <div class="d-flex align-center">
              <v-icon class="me-2">mdi-calendar</v-icon>
              {{ safeFormatDate(prevConsultation.dateAndTime) }}
              <v-spacer></v-spacer>
              <v-chip v-if="prevConsultation.proms?.length" size="small" class="me-2">
                {{ prevConsultation.proms.length }} {{ $t('consultationOverview.forms') }}
              </v-chip>
            </div>
          </v-expansion-panel-title>
          <v-expansion-panel-text>
            <div class="mb-4">
              <p><strong>{{ $t('consultationOverview.consultationId') }}:</strong> {{ prevConsultation.id }}</p>
              <p v-if="prevConsultation.reasonForConsultation?.length">
                <strong>{{ $t('consultationOverview.reasonForConsultation') }}:</strong>
                <v-chip
                  v-for="reason in prevConsultation.reasonForConsultation"
                  :key="reason"
                  size="small"
                  class="me-1 ms-1">
                  {{ reason }}
                </v-chip>
              </p>
            </div>

            <div v-if="prevConsultation.proms?.length">
              <h4 class="mb-3">{{ $t('consultationOverview.forms') }}</h4>
              <v-row>
                <v-col
                  v-for="(form, formIndex) in prevConsultation.proms"
                  :key="form.id == null ? `prev-form-${formIndex}` : String(form.id)"
                  cols="12"
                  md="6">
                  <ConsultationFormSummaryCard
                    :form="form"
                    compact
                    @open-form="emit('open-form', $event)"
                    @open-feedback="emit('open-feedback', $event)" />
                </v-col>
              </v-row>
            </div>

            <v-btn
              class="mt-3"
              color="primary"
              variant="outlined"
              @click="emit('open-consultation', prevConsultation.id)">
              {{ $t('consultationOverview.viewFullConsultation') }}
            </v-btn>
          </v-expansion-panel-text>
        </v-expansion-panel>
      </v-expansion-panels>
    </v-card-text>
  </v-card>
</template>
