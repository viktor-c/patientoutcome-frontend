<script setup lang="ts">
import type { ApiConsultationForm } from '@/types'
import ConsultationFormSummaryCard from '@/components/consultation/ConsultationFormSummaryCard.vue'

defineProps<{
  forms: ApiConsultationForm[]
  canArchiveForm: boolean
}>()

const emit = defineEmits<{
  'open-form': [formId: string]
  'open-feedback': [form: ApiConsultationForm]
  'archive-form': [{ formId: string; formTitle: string }]
}>()
</script>

<template>
  <v-card class="mb-6" v-if="forms.length">
    <v-card-title>
      <v-icon class="me-2">mdi-form-select</v-icon>
      {{ $t('consultationOverview.currentConsultationForms') }}
    </v-card-title>
    <v-card-text>
      <v-row>
        <v-col
          v-for="(form, index) in forms"
          :key="form.id == null ? `form-${index}` : String(form.id)"
          cols="12"
          md="6"
          lg="4">
          <ConsultationFormSummaryCard
            :form="form"
            :show-comments="true"
            :can-archive="canArchiveForm"
            @open-form="emit('open-form', $event)"
            @open-feedback="emit('open-feedback', $event)"
            @archive-form="emit('archive-form', $event)" />
        </v-col>
      </v-row>
    </v-card-text>
  </v-card>
</template>
