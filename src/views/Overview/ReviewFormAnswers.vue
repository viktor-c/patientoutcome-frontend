<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useDateFormat } from '@/composables/useDateFormat'
import PluginFormRenderer from '@/forms/components/PluginFormRenderer.vue'
import { type Form, type ScoringData } from '@/types'
import { type FormSubmissionData, type FormComponentContext } from '@/forms/types'
import type { FormAnswerComment } from '@/types/backend/scoring'
import { useNotifierStore } from '@/stores/notifierStore'
import FormProgressCard from '@/components/FormProgressCard.vue'

import { ResponseError } from '@/api'
import { formApi } from '@/api'
import { logger } from '@/services/logger'

const componentName = 'ReviewFormAnswers.vue'
const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const notifierStore = useNotifierStore()
const { formatLocalizedCustomDate } = useDateFormat()

// Get formId from route params
const formId = route.params.formId as string

const getIdFromUnknown = (value: unknown): string => {
  if (typeof value === 'string') return value
  if (value && typeof value === 'object') {
    const idObj = value as Record<string, unknown>
    return String(idObj._id || idObj.id || '')
  }
  return String(value ?? '')
}

const getFormRecord = () => (form.value || {}) as Record<string, unknown>

const getRelevantSurgeryDate = (caseValue: unknown, consultationValue: unknown): string | null => {
  if (!caseValue || typeof caseValue !== 'object') return null

  const surgeries = (caseValue as Record<string, unknown>).surgeries
  if (!Array.isArray(surgeries) || surgeries.length === 0) return null

  const consultationDateAndTime =
    consultationValue && typeof consultationValue === 'object'
      ? (consultationValue as Record<string, unknown>).dateAndTime
      : null
  const consultationTime = new Date(String(consultationDateAndTime ?? ''))
  const consultationTimestamp = Number.isNaN(consultationTime.getTime()) ? null : consultationTime.getTime()

  const datedSurgeries = surgeries
    .map((surgery) => {
      if (!surgery || typeof surgery !== 'object') return null
      const surgeryDate = (surgery as Record<string, unknown>).surgeryDate
      if (typeof surgeryDate !== 'string' || surgeryDate.length === 0) return null
      const timestamp = new Date(surgeryDate).getTime()
      if (Number.isNaN(timestamp)) return null
      return { surgeryDate, timestamp }
    })
    .filter((entry): entry is { surgeryDate: string; timestamp: number } => entry !== null)
    .sort((left, right) => left.timestamp - right.timestamp)

  if (datedSurgeries.length === 0) return null

  if (consultationTimestamp == null) {
    return datedSurgeries[datedSurgeries.length - 1].surgeryDate
  }

  const mostRecentBeforeConsultation = [...datedSurgeries]
    .reverse()
    .find((entry) => entry.timestamp <= consultationTimestamp)

  return mostRecentBeforeConsultation?.surgeryDate ?? datedSurgeries[datedSurgeries.length - 1].surgeryDate
}

// State
const form = ref<Form | null>(null)
const formData = ref<unknown>({})
const originalFormData = ref<unknown>({})
const formScoring = ref<ScoringData | null>(null)
const formCompletionStatus = ref<'draft' | 'incomplete' | 'complete'>("draft")
const reviewComments = ref<FormAnswerComment[]>([])
const originalComments = ref<FormAnswerComment[]>([])
const newCommentQuestionKey = ref('')
const newCommentContent = ref('')
const showRawData = ref(false)
const selectedKeys = ref<Set<string>>(new Set())
const loading = ref(true)
const saving = ref(false)
const showLeaveDialog = ref(false)

// Computed properties for display
const patientId = computed(() => {
  if (!form.value?.caseId) return t('common.notAvailable')

  // Handle both string and object cases for caseId (which represents patientId)
  const caseId = form.value.caseId
  if (typeof caseId === 'string') {
    return caseId
  } else if (caseId && typeof caseId === 'object') {
    const idObj = caseId as Record<string, unknown>
    return String(idObj._id || idObj.id || '')
  }
  return String(caseId)
})
const consultationId = computed(() => {
  if (!form.value?.consultationId) return t('common.notAvailable')

  // Handle both string and object cases for consultationId
  const consId = form.value.consultationId
  if (typeof consId === 'string') {
    return consId
  } else if (consId && typeof consId === 'object') {
    const idObj = consId as Record<string, unknown>
    return String(idObj._id || idObj.id || '')
  }
  return String(consId)
})
const consultationDate = computed(() => {
  // This will need to be adapted based on actual data structure
  return t('common.notAvailable')
})
const completedDate = computed(() => {
  if (!form.value?.patientFormData?.completedAt) return t('common.notAvailable')
  return formatLocalizedCustomDate(form.value.patientFormData.completedAt, 'DD.MM.YYYY HH:mm:ss')
})
const lastUpdatedDate = computed(() => {
  if (!form.value?.updatedAt) return t('common.notAvailable')
  return formatLocalizedCustomDate(form.value.updatedAt, 'DD.MM.YYYY HH:mm:ss')
})

const formStartTime = computed(() => {
  // Use patientFormData.beginFill if available, otherwise formStartTime
  const startTime = form.value?.patientFormData?.beginFill || (getFormRecord().formStartTime as string | undefined)
  if (!startTime) return t('common.notAvailable')
  return formatLocalizedCustomDate(startTime, 'DD.MM.YYYY HH:mm:ss')
})

const formContext = computed<FormComponentContext | undefined>(() => {
  const surgeryDate = getRelevantSurgeryDate(form.value?.caseId, form.value?.consultationId)
  if (!surgeryDate) return undefined

  return {
    surgeryDate,
  }
})

const formDuration = computed(() => {
  // Try to use completionTimeSeconds first
  const seconds = Number(getFormRecord().completionTimeSeconds || 0)
  if (seconds && seconds > 0) {
    const minutes = Math.floor(seconds / 60)
    const secs = Math.floor(seconds % 60)
    return `${minutes}:${String(secs).padStart(2, '0')} min`
  }

  // Calculate from start and end times if completionTimeSeconds is not available
  const startTime = form.value?.patientFormData?.beginFill || (getFormRecord().formStartTime as string | undefined)
  const endTime = form.value?.patientFormData?.completedAt

  if (!startTime || !endTime) return t('common.notAvailable')

  const start = new Date(startTime).getTime()
  const end = new Date(endTime).getTime()
  const durationSeconds = Math.floor((end - start) / 1000)

  if (durationSeconds <= 0) return t('common.notAvailable')

  const minutes = Math.floor(durationSeconds / 60)
  const secs = Math.floor(durationSeconds % 60)
  return `${minutes}:${String(secs).padStart(2, '0')} min`
})

const hasChanges = computed(() => {
  return JSON.stringify(formData.value) !== JSON.stringify(originalFormData.value)
    || JSON.stringify(reviewComments.value) !== JSON.stringify(originalComments.value)
})

const wasSaved = ref(false)

const reviewFormChipState = computed<'unchanged' | 'unsaved' | 'saved'>(() => {
  if (hasChanges.value) return 'unsaved'
  if (wasSaved.value) return 'saved'
  return 'unchanged'
})

const reviewFormChipLabel = computed(() => {
  switch (reviewFormChipState.value) {
    case 'unsaved':
      return t('reviewForm.unsavedState')
    case 'saved':
      return t('reviewForm.savedState')
    default:
      return t('reviewForm.unchangedState')
  }
})

const reviewFormChipColor = computed(() => {
  switch (reviewFormChipState.value) {
    case 'unsaved':
      return 'warning'
    case 'saved':
      return 'success'
    default:
      return 'info'
  }
})

const normalizeComments = (comments: unknown): FormAnswerComment[] => {
  if (!Array.isArray(comments)) return []
  return comments
    .map((entry) => {
      if (!entry || typeof entry !== 'object') return null
      const candidate = entry as Record<string, unknown>
      const content = typeof candidate.content === 'string' ? candidate.content.trim() : ''
      if (!content) return null

      return {
        questionKey: typeof candidate.questionKey === 'string' ? candidate.questionKey : null,
        questionLabel: typeof candidate.questionLabel === 'string' ? candidate.questionLabel : null,
        content,
        createdAt: typeof candidate.createdAt === 'string' ? candidate.createdAt : new Date().toISOString(),
        createdByUserId: typeof candidate.createdByUserId === 'string' ? candidate.createdByUserId : null,
        createdByUsername: typeof candidate.createdByUsername === 'string' ? candidate.createdByUsername : null,
        source: candidate.source === 'staff' ? 'staff' : 'patient',
      } as FormAnswerComment
    })
    .filter((entry): entry is FormAnswerComment => entry !== null)
}

const addReviewComment = () => {
  const content = newCommentContent.value.trim()
  if (!content) return

  reviewComments.value = [
    ...reviewComments.value,
    {
      questionKey: newCommentQuestionKey.value.trim() || null,
      questionLabel: null,
      content,
      createdAt: new Date().toISOString(),
      createdByUserId: null,
      createdByUsername: null,
      source: 'staff',
    },
  ]

  newCommentQuestionKey.value = ''
  newCommentContent.value = ''
}

const rendererLocale = computed(() => String(locale.value || 'en'))
const pluginRendererKey = computed(() => `${templateId.value}-${rendererLocale.value}`)

// Extract the template ID (handle both string and populated object)
const templateId = computed(() => {
  if (!form.value) return ''

  const formTemplateId = getFormRecord().formTemplateId

  // If it's already a string, return it
  if (typeof formTemplateId === 'string') {
    return formTemplateId
  }

  // If it's an object with _id or id, extract the string
  if (formTemplateId && typeof formTemplateId === 'object') {
    const templateObj = formTemplateId as Record<string, unknown>
    return String(templateObj._id || templateObj.id || '')
  }

  // Fallback to form's own _id
  return String(getFormRecord()._id || '')
})

// Load form data
onMounted(async () => {
  try {
    const response = await formApi.getFormById({ formId })
    const formReponseData = response.responseObject as Form
    if (response.responseObject) {
      logger.debug("Form response data is", formReponseData)
      logger.debug("Form caseId (patientId) is ", formReponseData.caseId)
      logger.debug("Form consultationId is ", formReponseData.consultationId)
      logger.debug("Form data is ", formReponseData.patientFormData)
      logger.debug("Form completion status is, ", formReponseData.patientFormData?.fillStatus)

      // FIX: Unwrap any incorrectly nested data structure
      // Check if formData has a 'body' wrapper (from old corrupted data)
      const loadedPatientFormData = (formReponseData.patientFormData as FormSubmissionData | undefined) || null
      const initialSubmissionData: FormSubmissionData = loadedPatientFormData
        ? {
          ...loadedPatientFormData,
          rawFormData: loadedPatientFormData.rawFormData || {},
          comments: normalizeComments(loadedPatientFormData.comments),
        }
        : {
          rawFormData: {},
          fillStatus: 'draft',
          completedAt: null,
          beginFill: null,
          comments: [],
        }

      originalFormData.value = JSON.parse(JSON.stringify(initialSubmissionData))
      formData.value = JSON.parse(JSON.stringify(initialSubmissionData))
      reviewComments.value = normalizeComments(initialSubmissionData.comments)
      originalComments.value = JSON.parse(JSON.stringify(reviewComments.value))
      formCompletionStatus.value = formReponseData.patientFormData?.fillStatus ? formReponseData.patientFormData.fillStatus : "draft"
      form.value = formReponseData as unknown as Form
    }
  } catch (error: unknown) {
    let errorMessage = 'An unexpected error occurred'
    if (error instanceof ResponseError) {
      errorMessage = (await error.response.json()).message
    }
    logger.error(`${componentName}: Failed to load form:`, errorMessage)
    notifierStore.notify(t('reviewForm.loadError'), 'error')
  } finally {
    loading.value = false
  }
})

// Handle form data changes - receives FormSubmissionData from plugin
const handleFormDataChange = (submissionData: FormSubmissionData) => {
  logger.debug(`${componentName}: Form data changed:`, submissionData)
  // Store full submission data
  formData.value = submissionData
  formScoring.value = submissionData as unknown as ScoringData
  formCompletionStatus.value = submissionData.fillStatus

}

// Save changes
const saveChanges = async () => {
  if (!hasChanges.value) {
    notifierStore.notify(t('reviewForm.noChanges'), 'info')
    return
  }

  saving.value = true
  try {
    const existingPatientFormData = (form.value?.patientFormData || null) as FormSubmissionData | null
    const candidateFormData = formData.value as FormSubmissionData
    const hasRawFormData = Boolean(candidateFormData && typeof candidateFormData === 'object' && 'rawFormData' in candidateFormData)
    const payloadPatientFormData: FormSubmissionData = hasRawFormData
      ? {
        ...candidateFormData,
        comments: [...reviewComments.value],
      }
      : {
        ...(existingPatientFormData || {
          rawFormData: originalFormData.value as Record<string, Record<string, string | number | null>>,
          fillStatus: formCompletionStatus.value,
          completedAt: null,
          beginFill: null,
        }),
        comments: [...reviewComments.value],
      }

    // Prepare update payload with PatientFormData structure
    const updatePayload: Parameters<typeof formApi.updateForm>[0] = {
      formId,
      updateFormRequest: {
        patientFormData: payloadPatientFormData as never
      }
    }
    logger.debug('=== ReviewFormAnswers FRONTEND: Data being sent to API ===')
    logger.debug('Full payload:', JSON.stringify(updatePayload, null, 2))
    logger.debug('========================================')

    await formApi.updateForm(updatePayload)

    // Update original data after successful save
    originalFormData.value = JSON.parse(JSON.stringify(formData.value))
    originalComments.value = JSON.parse(JSON.stringify(reviewComments.value))
    wasSaved.value = true
    notifierStore.notify(t('reviewForm.saveSuccess'), 'success')

    navigateToConsultationOverview()
  } catch (error: unknown) {
    let errorMessage = 'An unexpected error occurred'
    if (error instanceof ResponseError) {
      errorMessage = (await error.response.json()).message
    }
    logger.error(`${componentName}: Failed to save form:`, errorMessage)
    notifierStore.notify(t('reviewForm.saveError'), 'error')
  } finally {
    saving.value = false
  }
}

const navigateToConsultationOverview = () => {
  if (form.value?.consultationId) {
    const consultationId = getIdFromUnknown(form.value.consultationId)

    logger.debug('Navigating to consultation overview with ID:', consultationId)
    router.push({
      name: 'consultationoverview',
      params: { consultationId }
    })
    return
  }

  router.back()
}

// Cancel changes
const cancelChanges = () => {
  if (hasChanges.value) {
    // Reset the form data and force re-render
    formData.value = JSON.parse(JSON.stringify(originalFormData.value))
    notifierStore.notify(t('reviewForm.changesCancelled'), 'info')
  }

  navigateToConsultationOverview()
}

// Go back
const goBack = () => {
  if (hasChanges.value) {
    showLeaveDialog.value = true
    return
  }

  navigateToConsultationOverview()
}

const handleLeaveDialogSave = async () => {
  showLeaveDialog.value = false
  await saveChanges()
}

const handleLeaveDialogDiscard = () => {
  showLeaveDialog.value = false
  cancelChanges()
}

const getCaseId = (): string => {
  if (!form.value?.caseId) return 'unknown'
  const caseId = form.value.caseId
  if (typeof caseId === 'string') return caseId
  if (caseId && typeof caseId === 'object') {
    const idObj = caseId as Record<string, unknown>
    return String(idObj._id || idObj.id || 'unknown')
  }
  return String(caseId)
}

const getPatientFormDataKeys = (): string[] => {
  if (!form.value?.patientFormData) return []
  return Object.keys(form.value.patientFormData as Record<string, unknown>)
}

// Helper functions for file operations
const downloadData = (data: unknown, filename: string) => {
  const dataStr = JSON.stringify(data, null, 2)
  const blob = new Blob([dataStr], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
  notifierStore.notify(t('reviewForm.downloadSuccess'), 'success')
}

const copyDataToClipboard = async (data: unknown) => {
  try {
    const dataStr = JSON.stringify(data, null, 2)
    await navigator.clipboard.writeText(dataStr)
    notifierStore.notify(t('reviewForm.copiedToClipboard'), 'success')
  } catch (error) {
    logger.error('Failed to copy to clipboard:', error)
    notifierStore.notify(t('reviewForm.copyError'), 'error')
  }
}

const downloadIndividualItem = (key: string) => {
  const data = (form.value?.patientFormData as Record<string, unknown>)?.[key]
  downloadData(data, `case-${getCaseId()}-form-${formId}-${key}.json`)
}

const copyIndividualItem = async (key: string) => {
  const data = (form.value?.patientFormData as Record<string, unknown>)?.[key]
  await copyDataToClipboard(data)
}

const downloadAllItems = () => {
  downloadData(form.value?.patientFormData || {}, `case-${getCaseId()}-form-${formId}-complete.json`)
}

const copyAllItems = async () => {
  await copyDataToClipboard(form.value?.patientFormData || {})
}

const toggleSelection = (key: string) => {
  if (selectedKeys.value.has(key)) {
    selectedKeys.value.delete(key)
  } else {
    selectedKeys.value.add(key)
  }
}

const downloadSelectedItems = () => {
  if (selectedKeys.value.size === 0) return
  const selectedData: Record<string, unknown> = {}
  selectedKeys.value.forEach((key) => {
    selectedData[key] = (form.value?.patientFormData as Record<string, unknown>)?.[key]
  })
  downloadData(selectedData, `case-${getCaseId()}-form-${formId}-selected.json`)
}

const copySelectedItems = async () => {
  if (selectedKeys.value.size === 0) return
  const selectedData: Record<string, unknown> = {}
  selectedKeys.value.forEach((key) => {
    selectedData[key] = (form.value?.patientFormData as Record<string, unknown>)?.[key]
  })
  await copyDataToClipboard(selectedData)
}
</script>

<template>
  <v-container id="review-form-answers" data-testid="review-form-answers">
    <!-- Loading state -->
    <div v-if="loading" class="text-center py-8">
      <v-progress-circular indeterminate color="primary" size="64"></v-progress-circular>
      <p class="mt-4">{{ t('reviewForm.loading') }}</p>
    </div>

    <!-- Error state -->
    <div v-else-if="!form" class="text-center py-8">
      <v-icon color="error" size="64">mdi-alert-circle</v-icon>
      <h2 class="mt-4">{{ t('reviewForm.notFound') }}</h2>
      <v-btn @click="goBack" class="mt-4">{{ t('notFound.goBack') }}</v-btn>
    </div>

    <!-- Form content -->
    <div v-else>
      <!-- Header with form info -->
      <v-card class="mb-2 ">
        <v-card-title class="d-flex align-center">
          <v-btn
                 icon="mdi-arrow-left"
                 variant="text"
                 @click="goBack"
                 class="me-2"></v-btn>
          {{ t('reviewForm.title') }}
          <v-spacer></v-spacer>
          <v-btn
                 v-if="hasChanges || saving"
                 color="green darken-1"
                 :loading="saving"
                 @click="saveChanges">
            {{ t('buttons.saveChanges') }}
          </v-btn>
          <v-chip
                  :color="reviewFormChipColor"
                  variant="outlined">
            {{ reviewFormChipLabel }}
          </v-chip>
        </v-card-title>

        <v-card-text class="py-2 px-3">
          <v-row density="compact">
            <v-col cols="12" md="4" class="py-1">
              <v-list-item class="px-0 py-0">
                <template #prepend>
                  <v-icon size="small">mdi-calendar</v-icon>
                </template>
                <v-list-item-title>{{ t('reviewForm.consultationDate') }}</v-list-item-title>
                <v-list-item-subtitle>{{ consultationDate }}</v-list-item-subtitle>
              </v-list-item>
              <v-list density="compact" class="metadata-list">
                <v-list-item class="px-0 py-0">
                  <template #prepend>
                    <v-icon size="small">mdi-account</v-icon>
                  </template>
                  <v-list-item-title>{{ t('reviewForm.patientId') }}</v-list-item-title>
                  <v-list-item-subtitle>{{ patientId }}</v-list-item-subtitle>
                </v-list-item>

                <v-list-item class="px-0 py-0">
                  <template #prepend>
                    <v-icon size="small">mdi-calendar-check</v-icon>
                  </template>
                  <v-list-item-title>{{ t('reviewForm.consultationId') }}</v-list-item-title>
                  <v-list-item-subtitle>{{ consultationId }}</v-list-item-subtitle>
                </v-list-item>
              </v-list>
            </v-col>

            <v-col cols="12" md="4" class="py-1">
              <v-list density="compact" class="metadata-list">
                <v-list-item v-if="form.patientFormData?.completedAt" class="px-0 py-0">
                  <template #prepend>
                    <v-icon size="small">mdi-check-circle</v-icon>
                  </template>
                  <v-list-item-title>{{ t('reviewForm.completedDate') }}</v-list-item-title>
                  <v-list-item-subtitle>{{ completedDate }}</v-list-item-subtitle>
                </v-list-item>

                <v-list-item class="px-0 py-0">
                  <template #prepend>
                    <v-icon size="small">mdi-update</v-icon>
                  </template>
                  <v-list-item-title>{{ t('reviewForm.lastUpdated') }}</v-list-item-title>
                  <v-list-item-subtitle>{{ lastUpdatedDate }}</v-list-item-subtitle>
                </v-list-item>
              </v-list>
            </v-col>

            <v-col cols="12" md="4" class="py-1">
              <v-list density="compact" class="metadata-list">
                <v-list-item v-if="form.patientFormData?.beginFill || (form as any)?.formStartTime" class="px-0 py-0">
                  <template #prepend>
                    <v-icon size="small">mdi-play-circle</v-icon>
                  </template>
                  <v-list-item-title>{{ t('reviewForm.formStartTime') }}</v-list-item-title>
                  <v-list-item-subtitle>{{ formStartTime }}</v-list-item-subtitle>
                </v-list-item>
                <v-list-item
                             v-if="(form.patientFormData?.beginFill || (form as any)?.formStartTime) && (form.patientFormData?.completedAt || (form as any)?.completionTimeSeconds)"
                             class="px-0 py-0">
                  <template #prepend>
                    <v-icon size="small">mdi-timer</v-icon>
                  </template>
                  <v-list-item-title>{{ t('reviewForm.formDuration') }}</v-list-item-title>
                  <v-list-item-subtitle>{{ formDuration }}</v-list-item-subtitle>
                </v-list-item>
              </v-list>
            </v-col>
          </v-row>
        </v-card-text>
      </v-card>

      <!-- Form content -->
      <v-card>
        <v-card-text class="px-4 py-6">
          <PluginFormRenderer
                              :key="pluginRendererKey"
                              :template-id="templateId"
                              :form-id="formId"
                              :show-version-controls="true"
                              :current-version="(form as any)?.currentVersion || 1"
                              :locale="rendererLocale"
                              :context="formContext"
                              :model-value="form?.patientFormData ?? null"
                              :is-review-mode="true"
                              :hide-navigation="true"
                              @update:model-value="handleFormDataChange" />
        </v-card-text>

        <!-- Display scoring if available -->
        <v-card-text v-if="formScoring" class="px-4 pt-0">
          <FormProgressCard
                            :scoring="formScoring"
                            :title="t('forms.subscales.overallProgress')"
                            :showSubmitButton="false" />
        </v-card-text>

        <v-divider />

        <v-card-text class="px-4 py-4">
          <h3 class="text-body-large mb-3">{{ t('reviewForm.comments') }}</h3>

          <v-expansion-panels v-if="reviewComments.length > 0" variant="accordion" class="mb-4">
            <v-expansion-panel v-for="(comment, index) in reviewComments" :key="`review-comment-${index}`">
              <v-expansion-panel-title>
                <div class="d-flex align-center ga-2">
                  <span class="text-body-small font-weight-bold">{{ comment.questionKey || t('forms.comments.formLevel')
                    }}</span>
                  <span class="text-body-small text-medium-emphasis">{{
                    formatLocalizedCustomDate(String(comment.createdAt),
                      'DD.MM.YYYY HH:mm') }}</span>
                </div>
              </v-expansion-panel-title>
              <v-expansion-panel-text>
                <div class="text-body-medium">{{ comment.content }}</div>
              </v-expansion-panel-text>
            </v-expansion-panel>
          </v-expansion-panels>
          <p v-else class="text-body-medium text-medium-emphasis mb-4">{{ t('reviewForm.noComments') }}</p>

          <v-row>
            <v-col cols="12" md="4">
              <v-text-field
                            v-model="newCommentQuestionKey"
                            :label="t('reviewForm.commentQuestionKey')"
                            :placeholder="t('reviewForm.commentQuestionPlaceholder')"
                            density="comfortable"
                            variant="outlined" />
            </v-col>
            <v-col cols="12" md="8">
              <v-textarea
                          v-model="newCommentContent"
                          :label="t('reviewForm.commentContent')"
                          rows="2"
                          auto-grow
                          variant="outlined" />
            </v-col>
          </v-row>
          <div class="d-flex justify-end">
            <v-btn color="primary" variant="tonal" :disabled="newCommentContent.trim().length === 0"
                   @click="addReviewComment">
              {{ t('reviewForm.addComment') }}
            </v-btn>
          </div>
        </v-card-text>
        <v-divider />
        <!-- Raw form data viewer -->
        <v-card-text class="px-4 py-4">
          <div class="d-flex align-center justify-space-between mb-4">
            <h3 class="text-body-large">{{ t('reviewForm.rawData') }}</h3>
            <div class="d-flex gap-2">
              <v-btn
                     v-if="getPatientFormDataKeys().length > 0"
                     size="small"
                     variant="tonal"
                     prepend-icon="mdi-download-multiple"
                     @click="downloadAllItems">
                {{ t('buttons.downloadAll') }}
              </v-btn>
              <v-btn
                     v-if="getPatientFormDataKeys().length > 0"
                     size="small"
                     variant="tonal"
                     prepend-icon="mdi-content-copy"
                     @click="copyAllItems">
                {{ t('buttons.copyAll') }}
              </v-btn>
              <v-btn
                     v-if="selectedKeys.size > 0"
                     size="small"
                     variant="tonal"
                     color="success"
                     prepend-icon="mdi-download"
                     @click="downloadSelectedItems">
                {{ t('buttons.downloadSelected') }}
              </v-btn>
              <v-btn
                     v-if="selectedKeys.size > 0"
                     size="small"
                     variant="tonal"
                     color="success"
                     prepend-icon="mdi-content-copy"
                     @click="copySelectedItems">
                {{ t('buttons.copySelected') }}
              </v-btn>
              <v-btn
                     variant="tonal"
                     size="small"
                     @click="showRawData = !showRawData"
                     :prepend-icon="showRawData ? 'mdi-chevron-up' : 'mdi-chevron-down'">
                {{ showRawData ? t('buttons.hide') : t('buttons.show') }}
              </v-btn>
            </div>
          </div>

          <v-expand-transition>
            <div v-if="showRawData">
              <div v-if="getPatientFormDataKeys().length > 0" class="mb-4">
                <div v-for="key in getPatientFormDataKeys()" :key="key" class="mb-3">
                  <v-card variant="outlined" class="bg-surface" :class="{ 'border-success': selectedKeys.has(key) }"
                          style="border-width: 2px;">
                    <v-card-title class="text-title-small d-flex align-center justify-space-between">
                      <div class="d-flex align-center gap-2 flex-grow-1">
                        <v-checkbox
                                    size="small"
                                    :model-value="selectedKeys.has(key)"
                                    @update:model-value="toggleSelection(key)"
                                    hide-details />
                        <span>{{ key }}</span>
                      </div>
                      <div class="d-flex gap-1">
                        <v-btn
                               size="x-small"
                               icon="mdi-content-copy"
                               variant="text"
                               @click="copyIndividualItem(key)"
                               :title="t('buttons.copy')" />
                        <v-btn
                               size="x-small"
                               icon="mdi-download"
                               variant="text"
                               @click="downloadIndividualItem(key)"
                               :title="t('buttons.download')" />
                      </div>
                    </v-card-title>
                    <v-card-text class="font-monospace text-body-small" style="overflow-x: auto;">
                      <pre>{{ JSON.stringify((form?.patientFormData as any)?.[key], null, 2) }}</pre>
                    </v-card-text>
                  </v-card>
                </div>
              </div>
              <div v-else class="text-center text-medium-emphasis py-4">
                {{ t('reviewForm.noRawData') }}
              </div>
            </div>
          </v-expand-transition>
        </v-card-text>

        <v-divider />

        <!-- Action buttons -->
        <v-card-actions class="px-4 pb-4">
          <v-spacer></v-spacer>

          <v-btn
                 variant="outlined"
                 @click="cancelChanges"
                 :disabled="!hasChanges || saving">
            {{ t('buttons.cancel') }}
          </v-btn>

          <v-btn
                 color="primary"
                 @click="saveChanges"
                 :disabled="!hasChanges"
                 :loading="saving">
            {{ t('buttons.saveChanges') }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </div>

    <v-dialog v-model="showLeaveDialog" width="auto" persistent>
      <v-card>
        <v-card-title class="text-title-large">{{ t('reviewForm.unsavedChangesTitle', 'Unsaved changes') }}</v-card-title>
        <v-card-text>{{ t('reviewForm.unsavedChangesWarning') }}</v-card-text>
        <v-card-actions class="justify-end flex-wrap ga-2">
          <v-btn size="small" variant="text"
                 @click="showLeaveDialog = false">
            {{ t('buttons.cancel') }}</v-btn>
          <v-btn size="small" variant="tonal" color="red"
                 @click="handleLeaveDialogDiscard">
            {{ t('reviewForm.discardChanges', 'Discard changes') }}</v-btn>
          <v-btn size="small" variant="flat" color="green"
                 @click="handleLeaveDialogSave" :loading="saving">
            {{ t('buttons.saveChanges') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-container>
</template>

<style scoped>
.v-card {
  border-radius: 12px;
}

.v-card-title {
  font-weight: 600;
}

.metadata-list {
  --v-list-padding-top: 0;
  --v-list-padding-bottom: 0;
}

.metadata-list :deep(.v-list-item) {
  min-height: 36px;
  padding-inline: 0;
  padding-top: 0;
  padding-bottom: 0;
}

.metadata-list :deep(.v-list-item-title),
.metadata-list :deep(.v-list-item-subtitle) {
  line-height: 1.15;
}

.metadata-list :deep(.v-list-item__prepend) {
  margin-inline-end: 8px;
}
</style>
