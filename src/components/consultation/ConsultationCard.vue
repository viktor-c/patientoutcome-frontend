<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDateFormat } from '@/composables/useDateFormat'
import { consultationApi } from '@/api'
import type { GetAllConsultations200Response } from '@/api'
import type { ApiConsultation as Consultation, ApiConsultationNote as ConsultationNote } from '@/types'

const { t } = useI18n()
const { formatLocalizedCustomDate } = useDateFormat()

// Props
const props = defineProps<{
  caseId: string | null | undefined
  patientId: string
}>()

// Emits
const emit = defineEmits<{
  'open-consultation': [consultationId: string | null | undefined],
  'update-consultations': [],
  'create-consultation': []
}>()

// State
const consultations = ref<Consultation[]>([])
const loading = ref(false)
const error = ref<string | null>(null)

// Helper function to safely format dates
const safeFormatDate = (date: string | null | undefined, format: string = 'DD.MM.YYYY HH:mm'): string => {
  if (!date) return t('common.notAvailable')
  return formatLocalizedCustomDate(date, format)
}

// Helper functions
const getConsultationStatusColor = (consultation: Consultation): string => {
  const formCount = consultation.proms?.length || 0
  const completedForms = consultation.proms?.filter((form) => form.patientFormData?.fillStatus === 'complete').length || 0

  if (formCount === 0) return 'grey'
  if (completedForms === formCount) return 'success'
  if (completedForms > 0) return 'warning'
  return 'info'
}

const getConsultationStatusText = (consultation: Consultation): string => {
  const formCount = consultation.proms?.length || 0
  const completedForms = consultation.proms?.filter((form) => form.patientFormData?.fillStatus === 'complete').length || 0

  if (formCount === 0) return t('patientOverview.noForms')
  return `${completedForms}/${formCount} ${t('patientOverview.formsCompleted')}`
}

const formatNotesList = (notes: ConsultationNote[] | undefined): string => {
  if (!notes || notes.length === 0) return t('patientOverview.noNotes')
  return notes.map(note => {
    const noteObj = note as unknown as Record<string, unknown>
    const content = noteObj.content || noteObj.text || 'No content'
    const createdAt = noteObj.createdAt || noteObj.date || 'No date'
    return `${content} (${createdAt})`
  }).join(', ')
}

// Helper function to safely extract consultation ID
const getConsultationId = (consultation: Consultation): string => {
  if (typeof consultation.id === 'string') {
    return consultation.id
  } else if (typeof consultation.id === 'object' && consultation.id !== null) {
    const idObj = consultation.id as Record<string, unknown>
    return String(idObj._id || idObj.id || consultation.id)
  } else {
    return String(consultation.id)
  }
}

// Computed
const sortedConsultations = computed(() => {
  return [...consultations.value].sort((a, b) => {
    const dateA = new Date(a.dateAndTime || '').getTime()
    const dateB = new Date(b.dateAndTime || '').getTime()
    return dateB - dateA // Most recent first
  })
})

// Methods
const fetchConsultations = async () => {
  if (!props.caseId) {
    consultations.value = []
    return
  }

  loading.value = true
  error.value = null

  try {
    const response: GetAllConsultations200Response = await consultationApi.getAllConsultations({
      caseId: props.caseId
    })

    if (response.success && response.responseObject) {
      consultations.value = response.responseObject
    } else {
      consultations.value = []
      error.value = response.message || t('common.errorLoadingData')
    }
  } catch (err: unknown) {
    console.error('Error fetching consultations:', err)
    error.value = err instanceof Error ? err.message : t('common.errorLoadingData')
    consultations.value = []
  } finally {
    loading.value = false
  }
}

const refreshConsultations = async () => {
  await fetchConsultations()
  emit('update-consultations')
}

// Lifecycle
onMounted(async () => {
  await fetchConsultations()
})

// Watch for caseId changes
watch(
  () => props.caseId,
  () => {
    fetchConsultations()
  }
)

// Expose refresh method for parent components
defineExpose({
  refreshConsultations
})
</script>

<template>
  <v-card variant="outlined">
    <v-card-title class="text-title-large">
      <div class="d-flex align-center w-100">
        <v-icon class="me-2">mdi-calendar-multiple</v-icon>
        {{ t('patientOverview.consultations') }}
        <v-chip size="small" class="ms-2">{{ consultations.length }}</v-chip>
        <v-spacer />
        <v-btn
               icon="mdi-plus"
               variant="text"
               size="small"
               @click="$emit('create-consultation')"
               class="ms-2">
        </v-btn>
        <v-btn
               icon="mdi-refresh"
               variant="text"
               size="small"
               :loading="loading"
               @click="refreshConsultations"
               class="ms-2">
        </v-btn>
      </div>
    </v-card-title>

    <v-card-text>
      <!-- Loading State -->
      <div v-if="loading" class="text-center py-4">
        <v-progress-circular indeterminate color="primary" size="48" />
        <p class="mt-2 text-medium-emphasis">{{ t('common.loading') }}</p>
      </div>

      <!-- Error State -->
      <div v-else-if="error" class="text-center py-4">
        <v-icon color="error" size="48">mdi-alert-circle</v-icon>
        <p class="mt-2 text-error">{{ error }}</p>
        <v-btn
               color="primary"
               variant="outlined"
               size="small"
               @click="fetchConsultations"
               class="mt-2">
          {{ t('common.retry') }}
        </v-btn>
      </div>

      <!-- Empty State -->
      <div v-else-if="!consultations.length" class="text-center py-4">
        <v-icon color="grey" size="48">mdi-calendar-blank</v-icon>
        <p class="mt-2 text-medium-emphasis">{{ t('patientOverview.noConsultations') }}</p>
      </div>

      <!-- Consultations Timeline -->

      <div v-else
           v-for="(consultation, consultationIndex) in sortedConsultations"
           :key="getConsultationId(consultation) || `consultation-${consultationIndex}`"
           :dot-color="getConsultationStatusColor(consultation)"
           size="small">

        <div class="text-body-small text-medium-emphasis">

        </div>

        <v-card variant="outlined" size="small" class="mb-2">
          <v-card-title>
            <div class="d-flex align-center justify-space-between mb-2">{{ safeFormatDate(consultation.dateAndTime,
              'DD.MM.YY') }}
              <div class="text-title-small">
                <RouterLink
                            class="consultation-id-link"
                            :to="{ name: 'consultationoverview', params: { consultationId: getConsultationId(consultation) } }">
                  {{ t('patientOverview.consultation') }} # {{ sortedConsultations.length - consultationIndex }}
                  <!-- {{ getConsultationId(consultation) }} -->
                </RouterLink>
              </div>
              <v-chip
                      :color="getConsultationStatusColor(consultation)"
                      size="x-small">
                {{ getConsultationStatusText(consultation) }}
              </v-chip>
            </div>
          </v-card-title>
          <v-card-text class="pa-3">



            <div class="d-flex flex-wrap align-center text-body-medium mb-2" style="gap:1rem;">
              <div>
                <strong>{{ t('patientOverview.dateTime') }}:</strong>
                {{ safeFormatDate(consultation.dateAndTime) }}
              </div>

              <div v-if="consultation.visitedBy?.length">
                <strong>{{ t('patientOverview.visitedBy') }}:</strong>
                <span class="ms-1">
                  <v-chip
                          v-for="(visitor, visitorIndex) in consultation.visitedBy"
                          :key="visitorIndex"
                          size="x-small"
                          color="info"
                          class="me-1">
                    {{ typeof visitor === 'string' ? visitor : `Visitor ${visitorIndex + 1}` }}
                  </v-chip>
                </span>
              </div>

              <div v-if="consultation.reasonForConsultation?.length">
                <strong>{{ t('patientOverview.reason') }}:</strong>
                <span class="ms-1">
                  <v-chip
                          v-for="reason in consultation.reasonForConsultation"
                          :key="reason"
                          size="x-small"
                          class="me-1">
                    {{ reason }}
                  </v-chip>
                </span>
              </div>
            </div>

            <div class="text-body-medium mb-2" v-if="consultation.notes?.length">
              <strong>{{ t('patientOverview.notes') }}:</strong>
              {{ formatNotesList(consultation.notes) }}
            </div>
            <!-- Forms and Details button on same row -->
            <div v-if="consultation.proms?.length" class="mt-3 d-flex align-center justify-space-between">
              <div>
                <div class="text-body-small text-medium-emphasis mb-2">
                  {{ t('patientOverview.forms') }}:
                </div>
                <div class="d-flex flex-wrap gap-1">
                  <v-chip
                          v-for="(form, formIndex) in consultation.proms"
                          :key="form.id == null ? `form-${formIndex}` : String(form.id)"
                          size="x-small"
                          :color="form.patientFormData?.fillStatus === 'complete' ? 'success' : 'warning'"
                          class="me-1">
                    {{ form.title || t('patientOverview.unnamedForm') }}
                    <template
                              v-if="form.patientFormData?.subscales?.total !== undefined && form.patientFormData?.subscales?.total !== null && form.patientFormData?.subscales.totalScore.rawScore !== undefined && form.patientFormData?.subscales.totalScore.rawScore !== null">
                      ({{ form.patientFormData?.subscales?.total.rawScore }})
                    </template>
                  </v-chip>
                </div>
              </div>

              <div class="ms-3">
                <RouterLink
                            :to="{ name: 'consultationoverview', params: { consultationId: getConsultationId(consultation) } }">
                  <v-btn color="primary" variant="text" size="small">
                    {{ t('patientOverview.viewDetails') }}
                  </v-btn>
                </RouterLink>
              </div>
            </div>
          </v-card-text>
        </v-card>
      </div>
    </v-card-text>
  </v-card>
</template>

<style scoped>
.v-timeline {
  /* Allow the timeline to expand and use the page (window) scrollbar
     instead of creating its own internal scrollbar. */
  max-height: none;
  overflow: visible;
}

.v-chip {
  font-weight: 500;
}

.text-title-large {
  font-weight: 600;
}
</style>
