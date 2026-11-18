<script setup lang="ts">
import { ref, onMounted, computed, watch, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import FormCompletionCelebration from '@/components/forms/FormCompletionCelebration.vue'
import PluginFormRenderer from '@/forms/components/PluginFormRenderer.vue'
import { ResponseError } from '@/api'
import { useNotifierStore } from '@/stores/notifierStore'
import { logger } from '@/services/logger'
import { useConsultationFlow } from '@/composables/useConsultationFlow'
import { useCodeAccessLogging } from '@/composables/useCodeAccessLogging'
import { getConsultationAccessWindowFromConsultation, type ConsultationAccessWindow } from '@/utils/consultationAccessWindow'
import { formatDateTimeForLocale } from '@/utils/localeDateTime'

import type { Form, PatientFormData } from '@/types/index'
import type { FormSubmissionData, FormComponentContext } from '@/forms/types'

function getAccessCodeValue(accessCode: unknown): string | null {
  if (!accessCode) return null

  if (typeof accessCode === 'string') {
    return accessCode
  }

  if (typeof accessCode === 'object' && accessCode !== null) {
    const code = (accessCode as Record<string, unknown>).code
    if (typeof code === 'string' && code.length > 0) {
      return code
    }
  }

  return null
}

function getRelevantSurgeryDate(consultation: unknown): string | null {
  if (!consultation || typeof consultation !== 'object') return null

  const consultationRecord = consultation as Record<string, unknown>
  const patientCase = consultationRecord.patientCaseId
  if (!patientCase || typeof patientCase !== 'object') return null

  const surgeries = (patientCase as Record<string, unknown>).surgeries
  if (!Array.isArray(surgeries) || surgeries.length === 0) return null

  const consultationTime = new Date(String(consultationRecord.dateAndTime ?? ''))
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

import { useWindowScroll, useWindowSize } from '@vueuse/core'
const { height, width } = useWindowSize()
const { y } = useWindowScroll()
import { useElementSize } from '@vueuse/core'
import { useTemplateRef } from 'vue'
const el = useTemplateRef('formContainer')
const { height: containerHeight } = useElementSize(el)

const { t, locale } = useI18n()
const { allForms, completedForms, pendingForms, processConsultation } = useConsultationFlow()
const { initializeAccessLog, trackFormOpened, trackFormCompleted, endAccessSession } = useCodeAccessLogging()

// Define props for the component
const { consultationId, externalCode } = defineProps<{ consultationId?: string; externalCode?: string }>()
logger.debug(`external code ${externalCode}, consultation ID ${consultationId}`)
const router = useRouter()

import { consultationApi, codeApi, formApi } from '@/api'

// Local mutable forms list for the sequential fill flow.
// Starts as the pending (not-yet-completed) forms, but can be switched
// to allForms when the user enters review mode.
const forms = ref<Form[]>([])
const currentFormIndex = ref(0) // Track the current form index
//const currentForm = ref<Form | null>(null); // Current form being displayed

const isLoading = ref(true)
const errorMessage = ref<string | null>(null)
const showSuccessMessage = ref(false)
const showFormCompletionCelebration = ref(false)
const showReadyPrompt = ref(false)
const readyPromptMode = ref<'initial' | 'next-form'>('initial')
const celebrationFormNumber = ref(0)
const celebrationTotalForms = ref(0)
const countdownProgress = ref(100) // Countdown progress for redirection
const showReviewOption = ref(false) // Show review option after all forms are filled
// completedForms and allForms are now reactive from the composable
const isReviewMode = ref(false) // True when reviewing completed forms
const isFinalized = ref(false) // True after code is deactivated
const consultationAccessWindow = ref<ConsultationAccessWindow | null>(null)
const consultationSurgeryDate = ref<string | null>(null)
const completionCaseAccessToken = ref<string | null>(externalCode ?? null)

const formContext = computed<FormComponentContext | undefined>(() => {
  if (!consultationSurgeryDate.value) return undefined
  return { surgeryDate: consultationSurgeryDate.value }
})

// Track when the current form was opened in this session so the backend can accumulate
// only the *actual* time spent filling, not idle time between sessions.
const sessionStartTime = ref<Date>(new Date())
watch(currentFormIndex, () => {
  sessionStartTime.value = new Date()
  // Track form opening for access logging
  if (externalCode && currentFormIndex.value < forms.value.length) {
    const currentForm = forms.value[currentFormIndex.value]
    if (currentForm._id) {
      trackFormOpened(currentForm._id)
    }
  }
})

const notifierStore = useNotifierStore()

onMounted(async () => {
  try {
    logger.debug('Fetching consultation forms...')
    // Fetch consultation ID using the code
    const consultationResponse = externalCode
      ? await consultationApi.getConsultationByCode({ code: externalCode })
      : await consultationApi.getConsultationById({ consultationId: consultationId || '' })
    logger.debug('response from consultationApi:', consultationResponse)
    if (!consultationResponse.responseObject) {
      throw new Error('Consultation not found for the provided code.')
    }

    consultationAccessWindow.value = getConsultationAccessWindowFromConsultation(consultationResponse.responseObject)
    consultationSurgeryDate.value = getRelevantSurgeryDate(consultationResponse.responseObject)
    completionCaseAccessToken.value = getAccessCodeValue(consultationResponse.responseObject.formAccessCode) ?? externalCode ?? null

    // Initialize access logging if using an external code
    if (externalCode) {
      const consultation = consultationResponse.responseObject as unknown as {
        patientCaseId?: unknown
        _id?: unknown
      }
      const patientCaseIdValue = consultation.patientCaseId
      let patientCaseIdStr = ''
      if (typeof patientCaseIdValue === 'string') {
        patientCaseIdStr = patientCaseIdValue
      } else if (typeof patientCaseIdValue === 'object' && patientCaseIdValue !== null) {
        const patientCaseRecord = patientCaseIdValue as Record<string, unknown>
        if (typeof patientCaseRecord.id === 'string') {
          patientCaseIdStr = patientCaseRecord.id
        } else if (typeof patientCaseRecord._id === 'string') {
          patientCaseIdStr = patientCaseRecord._id
        }
      }
      const consultationIdStr = typeof consultation._id === 'string' ? consultation._id : ''

      if (patientCaseIdStr && consultationIdStr) {
        initializeAccessLog({
          code: externalCode,
          patientCaseId: patientCaseIdStr,
          consultationId: consultationIdStr,
        })
        logger.debug('Code access logging initialized', {
          code: externalCode,
          patientCaseId: patientCaseIdStr,
          consultationId: consultationIdStr,
        })
      }
    }

    // Use the shared consultation flow logic
    await processConsultation(consultationResponse.responseObject)
    // Initialize the local forms list from the pending (incomplete) forms
    forms.value = [...pendingForms.value]

    logger.debug(`Found ${completedForms.value.length} completed forms and ${forms.value.length} pending forms`)

    // If all forms are already completed, show review option directly
    if (forms.value.length === 0 && completedForms.value.length > 0) {
      showReviewOption.value = true
    }

    startReadyPromptForInitialForm()
    currentFormIndex.value = 0 // Reset to the first form
  } catch (error: unknown) {
    let message = 'An unexpected error occurred'
    let statusCode = 0;
    if (error instanceof ResponseError) {
      message = (await error.response.json()).message;
      statusCode = (await error.response.json()).statusCode;
    }
    logger.error('Error fetching consultation forms:', message)
    logger.error('Status code returned: ', statusCode)
    if (statusCode == 404) { //consultation not found
      errorMessage.value = t('flow.consultationNotFoundMessage')
    } else if (statusCode == 400) { //validation error
      errorMessage.value = statusCode.toString() + message
    }
    else if (statusCode == 403) { //forbidden
      errorMessage.value = statusCode.toString() + message
    } else if (statusCode == 500) {  //error while retrieving
      errorMessage.value = statusCode.toString() + message
    } else {
      errorMessage.value = "unknown error" + statusCode.toString() + message
    }
  } finally {
    isLoading.value = false
    if (!errorMessage.value && forms.value.length === 0 && completedForms.value.length === 0) {
      router.go(-1)
      notifierStore.notify(t('flow.noFormsAvailable'), 'error')
    }
  }
})

// Clean up access session tracking on component unmount
onUnmounted(() => {
  // If the session is still active (user didn't complete), end it
  endAccessSession()
})

// Handle form data changes - receives FormSubmissionData from plugin
const processFormData = (submissionData: FormSubmissionData, formIndex: number) => {
  const currentFormId = forms.value[formIndex]?._id
  logger.debug(`ShowConsultationForms: processFormData called - formIndex=${formIndex}, formId=${currentFormId}`)
  logger.debug(`ShowConsultationForms: Received submission data:`, submissionData)

  if (!currentFormId || !submissionData) return

  // Store the raw form data (extract rawData from FormSubmissionData)
  if (currentFormId) {
    logger.debug(`ShowConsultationForms: Updating forms[${formIndex}].patientFormData`)
    forms.value[formIndex].patientFormData = submissionData as unknown as PatientFormData
    // Also update in allForms to keep data in sync
    const allFormIndex = allForms.value.findIndex(f => f._id === currentFormId)
    if (allFormIndex !== -1) {
      logger.debug(`ShowConsultationForms: Also updating allForms[${allFormIndex}].patientFormData`)
      allForms.value[allFormIndex].patientFormData = submissionData as unknown as PatientFormData
    }
  }
}

// Computed: count of incomplete forms
const incompleteForms = computed(() => {
  const incomplete: string[] = []
  for (const form of forms.value) {
    const formId = form._id
    if (!formId) continue

    // Form is incomplete if not in 'complete' status or if patientFormData doesn't exist
    const isComplete = form.patientFormData?.fillStatus === 'complete'

    if (!isComplete) {
      incomplete.push(formId)
    }
  }
  return incomplete
})

// Handle form submission
const saveCurrentForm = async (options: { markCompleted?: boolean } = {}) => {
  const currentForm = forms.value[currentFormIndex.value]
  if (!currentForm) {
    logger.error('ShowConsultationForms: Current form not found')
    notifierStore.notify(t('alerts.form.submitFailed'), 'error')
    return false
  }

  if (!currentForm._id) {
    logger.error('ShowConsultationForms: Form ID missing, cannot save form data')
    notifierStore.notify(t('alerts.form.submitFailed'), 'error')
    return false
  }

  try {
    logger.debug(`Saving form ${currentFormIndex.value}: ${currentForm._id}`)

    const savedAt = new Date()
    const patientFormData = (currentForm.patientFormData as PatientFormData | null | undefined)
    const activeTracking = ((patientFormData?.formFillTimeData ?? patientFormData?.timeTracking) ?? {}) as Record<string, unknown>
    const formTracking = (activeTracking.form as Record<string, unknown> | undefined) ?? {}
    const rawActiveDuration = activeTracking['activeDurationMs'] ?? formTracking['activeDurationMs'] ?? 0
    const effectiveActiveDurationMs = Number(rawActiveDuration)
    const trackedDurationMs = Number.isFinite(effectiveActiveDurationMs) && effectiveActiveDurationMs > 0
      ? effectiveActiveDurationMs
      : Math.max(0, savedAt.getTime() - (currentForm.patientFormData?.beginFill ? new Date(currentForm.patientFormData.beginFill).getTime() : sessionStartTime.value.getTime()))

    const timeTracking: Record<string, unknown> & { questions?: Record<string, unknown> } = {
      ...(activeTracking as Record<string, unknown>),
      startedAt: currentForm.patientFormData?.beginFill ?? sessionStartTime.value.toISOString(),
      completedAt: savedAt.toISOString(),
      activeDurationMs: trackedDurationMs,
      introduction: {
        ...((activeTracking as Record<string, unknown>).introduction as Record<string, unknown> | undefined ?? {}),
        savedAt: savedAt.toISOString(),
      },
      form: {
        ...((activeTracking as Record<string, unknown>).form as Record<string, unknown> | undefined ?? {}),
        savedAt: savedAt.toISOString(),
        activeDurationMs: trackedDurationMs,
      },
    }

    const questionTracking = (timeTracking.questions ?? {})
    const normalizedQuestionTracking = Object.fromEntries(
      Object.entries(questionTracking).map(([questionKey, rawValue]) => {
        const questionTiming = ((rawValue as Record<string, unknown> | undefined) ?? {})
        const answeredAt = questionTiming.answeredAt
        const savedAtValue = questionTiming.savedAt

        if ((answeredAt != null && answeredAt !== '') && (savedAtValue == null || savedAtValue === '')) {
          return [
            questionKey,
            {
              ...questionTiming,
              savedAt: savedAt.toISOString(),
            },
          ]
        }

        return [questionKey, questionTiming]
      }),
    )
    timeTracking.questions = normalizedQuestionTracking

    if (currentForm.patientFormData) {
      currentForm.patientFormData.formFillTimeData = timeTracking as never
      currentForm.patientFormData.timeTracking = timeTracking as never
    }

    const updatePayload: Parameters<typeof formApi.updateForm>[0] = {
      formId: currentForm._id,
      updateFormRequest: {
        code: externalCode ? externalCode : '',
        patientFormData: currentForm.patientFormData as never,
        completionTimeSeconds: Math.max(1, Math.round(trackedDurationMs / 1000)),
        formStartTime: sessionStartTime.value.toISOString(),
        formEndTime: savedAt.toISOString(),
      }
    }

    logger.debug('Form submission payload:', JSON.stringify(updatePayload, null, 2))

    await formApi.updateForm(updatePayload)
    logger.info(`Form ${currentForm._id} saved successfully`)
    notifierStore.notify(t('alerts.form.saved'), 'success')

    if (options.markCompleted && externalCode && currentForm._id) {
      trackFormCompleted(currentForm._id)
    }

    return true
  } catch (error: unknown) {
    logger.error(`Failed to save form ${currentForm._id}:`, error)
    let errorMessage = t('alerts.form.submitFailed')
    if (error instanceof ResponseError) {
      try {
        const errorData = await error.response.json()
        errorMessage = errorData.message || errorMessage
      } catch {
        errorMessage = error.message || errorMessage
      }
    }
    notifierStore.notify(errorMessage, 'error')
    return false
  }
}

const continueAfterCelebration = () => {
  showFormCompletionCelebration.value = false

  if (currentFormIndex.value < forms.value.length - 1) {
    logger.debug(`Moving to next form: ${currentFormIndex.value} -> ${currentFormIndex.value + 1}`)
    currentFormIndex.value++
    y.value = 0
    return
  }

  if (isReviewMode.value) {
    logger.debug(`In review mode, moving past last form`)
    currentFormIndex.value++
    y.value = 0
    return
  }

  logger.debug(`All forms filled, redirecting to completion info`)
  finalizeAndClose()
  y.value = 0
}

const handleCelebrationTimeout = () => {
  showFormCompletionCelebration.value = false
  startReadyPromptForNextForm()
}

const closeReadyPrompt = () => {
  showReadyPrompt.value = false
  if (readyPromptMode.value === 'initial') {
    currentFormIndex.value = 0
    y.value = 0
    return
  }

  showFormCompletionCelebration.value = true
}

const continueAfterReadyPrompt = () => {
  showReadyPrompt.value = false

  if (readyPromptMode.value === 'initial') {
    currentFormIndex.value = 0
    y.value = 0
    return
  }

  if (currentFormIndex.value < forms.value.length - 1) {
    currentFormIndex.value++
    y.value = 0
    return
  }

  if (isReviewMode.value) {
    currentFormIndex.value++
    y.value = 0
    return
  }

  finalizeAndClose()
  y.value = 0
}

const startReadyPromptForInitialForm = () => {
  if (forms.value.length === 0) return
  readyPromptMode.value = 'initial'
  showReadyPrompt.value = true
}

const startReadyPromptForNextForm = () => {
  readyPromptMode.value = 'next-form'
  showReadyPrompt.value = true
}

const submitForm = async () => {
  logger.debug(`========== submitForm() called ==========`)
  logger.debug(`Current form index: ${currentFormIndex.value}, Total forms: ${forms.value.length}`)

  const saved = await saveCurrentForm({ markCompleted: true })
  if (!saved) {
    return
  }

  logger.debug(`Form ${currentFormIndex.value} submitted.`)
  if (currentFormIndex.value < forms.value.length - 1) {
    if (!isReviewMode.value) {
      celebrationFormNumber.value = currentFormIndex.value + 1
      celebrationTotalForms.value = forms.value.length
      showFormCompletionCelebration.value = true
      return
    }

    currentFormIndex.value++
    y.value = 0
  } else if (isReviewMode.value) {
    logger.debug(`In review mode, moving past last form`)
    currentFormIndex.value++
    y.value = 0
  } else {
    logger.debug(`All forms filled, redirecting to completion info`)
    finalizeAndClose()
    y.value = 0
  }
  logger.debug(`========== submitForm() done ==========`)
}

const saveAndGoToPreviousForm = async () => {
  const saved = await saveCurrentForm()
  if (!saved) {
    return
  }

  if (currentFormIndex.value > 0) {
    currentFormIndex.value--
    y.value = 0
  }
}

const saveAndGoToNextForm = async () => {
  const saved = await saveCurrentForm()
  if (!saved) {
    return
  }

  if (currentFormIndex.value < forms.value.length - 1) {
    currentFormIndex.value++
    y.value = 0
  } else {
    finalizeAndClose()
    y.value = 0
  }
}

const startCountdown = () => {
  router.push({
    name: 'completioninfo',
    query: completionCaseAccessToken.value
      ? {
        ...(externalCode ? { externalCode } : {}),
        caseAccessToken: completionCaseAccessToken.value,
      }
      : externalCode
        ? { externalCode }
        : undefined,
  })
}

// Start reviewing previously completed forms
const startReview = () => {
  isReviewMode.value = true
  // Switch to all forms (including already-completed ones) for review
  forms.value = [...allForms.value]
  currentFormIndex.value = 0
  showReviewOption.value = false
  y.value = 0
}

// Finalize and deactivate the code
const finalizeAndClose = async () => {
  try {
    if (externalCode) {
      await codeApi.deactivateCode({ code: externalCode })
      logger.debug(`Code ${externalCode} deactivated successfully`)
      // End access session tracking
      endAccessSession()
    }
    isFinalized.value = true
    showSuccessMessage.value = true
    showReviewOption.value = false
    startCountdown()
  } catch (error) {
    logger.error('Error deactivating code:', error)
    // Still show success even if deactivation fails - forms are saved
    if (externalCode) {
      endAccessSession()
    }
    showSuccessMessage.value = true
    showReviewOption.value = false
    startCountdown()
  }
}

// Skip review and finalize directly
const skipReviewAndFinalize = () => {
  finalizeAndClose()
}

const currentForm = computed(() => {
  return forms.value[currentFormIndex.value] || null
})

// Calculate form fill progress
const formFillProgress = ref(0)

const onScroll = () => {
  const totalForms = forms.value.length
  if (totalForms === 0) return 0
  const formProgress = currentFormIndex.value / forms.value.length //float value between 0 and 1
  const oneFormRatio = 1 / forms.value.length //ratio of one form in the total progress
  //containerHeightis the height of the container with the forms
  // y is the current scroll position
  // height is the height of the window
  const scrollProgress = Math.min(1, y.value / (containerHeight.value - height.value + 0.01))
  formFillProgress.value = (formProgress + oneFormRatio * scrollProgress) * 100
  //console.debug(`Form fill progress: ${formProgress}, Scroll progress on the page: ${scrollProgress}, Value of progress bar: ${formFillProgress.value}`);
}

const gotoPreviousForm = () => {
  if (currentFormIndex.value > 0) {
    currentFormIndex.value--
    y.value = 0 // Reset scroll position for the previous form
  }
}

const isSmallScreen = computed(() => width.value < 1300)
console.debug(`ShowConsultationForms.vue isSmallScreen: ${isSmallScreen.value}, window.innerWidth: ${window.innerWidth}`)
</script>

<template>
  <v-container v-if="isLoading" class="loading-container">
    <v-progress-circular indeterminate color="primary" size="64"></v-progress-circular>
  </v-container>
  <v-container v-else :class="isSmallScreen ? 'w-100' : 'w-75'">
    <!-- Consultation access window notice (only relevant for external access via code) -->
    <v-alert
             v-if="externalCode && consultationAccessWindow"
             :type="consultationAccessWindow.isActive ? 'info' : 'warning'"
             variant="tonal"
             class="mb-3"
             density="compact">
      <v-icon start>mdi-calendar-clock</v-icon>
      <span>
        {{ t('qrCode.accessWindowRange', {
          from: formatDateTimeForLocale(consultationAccessWindow.activeFrom),
          until: formatDateTimeForLocale(consultationAccessWindow.activeUntil)
        }) }}
      </span>
    </v-alert>
    <!-- <v-container class="progress-bar-container">
      <v-progress-linear color="green" :model-value="formFillProgress" :height="8"></v-progress-linear>
    </v-container> -->
    <v-container>
      <transition name="slide-down">
        <!-- show error messages -->
        <v-card v-if="errorMessage">
          <v-card-text class="error">{{ errorMessage }}</v-card-text>
        </v-card>
        <!-- show success message after all forms are filled -->
        <v-card v-else-if="showSuccessMessage" class="pa-6">
          <h1 class="success-message">{{ t('flow.allFormsFilled') }}</h1>
          <p class="text-center text-grey mt-2">{{ t('flow.redirectingMessage') }}</p>
          <v-progress-linear :model-value="countdownProgress" color="blue" :height="8" class="mt-4"></v-progress-linear>
        </v-card>
        <!--  -->
        <v-card v-else-if="showReviewOption" class="pa-6">
          <v-card-title class="text-headline-small text-center">
            {{ t('flow.formsCompleted') }}
          </v-card-title>
          <v-card-text class="text-center">
            <p v-if="completedForms.length > 0" class="mb-4">
              {{ t('flow.previouslyFilledForms', { count: completedForms.length }) }}
            </p>
            <!-- Show incomplete forms warning -->
            <v-alert
                     v-if="incompleteForms.length > 0"
                     type="warning"
                     variant="tonal"
                     class="mb-4 text-left">
              <div class="d-flex flex-column">
                <strong>{{ t('flow.incompleteFormsWarning', { count: incompleteForms.length }) }}</strong>
                <span class="text-body-medium mt-2">{{ t('flow.incompleteFormsExplanation') }}</span>
              </div>
            </v-alert>
            <!-- all forms completed -->
            <v-alert
                     v-else
                     type="success"
                     variant="tonal"
                     class="mb-4">
              {{ t('flow.allFormsComplete') }}
            </v-alert>
            <p class="mb-4">{{ t('flow.reviewQuestion') }}</p>
          </v-card-text>
          <v-card-actions class="justify-center flex-wrap ga-4">
            <v-btn
                   color="primary"
                   variant="outlined"
                   size="large"
                   @click="startReview">
              <v-icon start>mdi-eye</v-icon>
              {{ incompleteForms.length > 0 ? t('flow.reviewIncompleteAnswers') : t('flow.reviewAnswers') }}
            </v-btn>
            <v-btn
                   color="success"
                   variant="flat"
                   size="large"
                   @click="skipReviewAndFinalize">
              <v-icon start>mdi-check</v-icon>
              {{ t('flow.finishWithoutReview') }}
            </v-btn>
          </v-card-actions>
        </v-card>
        <v-card v-else-if="isReviewMode && currentFormIndex >= forms.length" class="pa-6">
          <v-card-title class="text-headline-small text-center">
            {{ t('flow.reviewComplete') }}
          </v-card-title>
          <v-card-text class="text-center">
            <p>{{ t('flow.reviewCompleteMessage') }}</p>
          </v-card-text>
          <v-card-actions class="justify-center">
            <v-btn
                   color="success"
                   variant="flat"
                   size="large"
                   @click="finalizeAndClose">
              <v-icon start>mdi-check</v-icon>
              {{ t('flow.finishAndClose') }}
            </v-btn>
          </v-card-actions>
        </v-card>
        <v-card v-else-if="showReadyPrompt" class="pa-6 text-center">
          <h2 class="text-headline-small font-weight-bold mb-4">
            {{ readyPromptMode === 'initial' ? t('flow.readyToStartTitle') : t('flow.readyForNextFormTitle') }}
          </h2>
          <p class="mb-6 text-body-large text-medium-emphasis">
            {{ readyPromptMode === 'initial' ? t('flow.readyToStartDescription') : t('flow.readyForNextFormDescription')
            }}
          </p>
          <div class="d-flex justify-center flex-wrap ga-3">
            <v-btn color="primary" variant="elevated" size="large" @click="continueAfterReadyPrompt">
              {{ t('flow.readyToStartButton') }}
            </v-btn>
            <v-btn color="secondary" variant="outlined" size="large" @click="closeReadyPrompt">
              {{ t('flow.readyToStartLater') }}
            </v-btn>
          </div>
        </v-card>
        <FormCompletionCelebration
                                   v-else-if="showFormCompletionCelebration"
                                   :current="celebrationFormNumber"
                                   :total="celebrationTotalForms"
                                   :countdown-seconds="15"
                                   @continue="continueAfterCelebration"
                                   @timeout="handleCelebrationTimeout" />
        <v-card v-else-if="currentForm" v-scroll="onScroll" ref="formContainer">
          <!-- <v-chip v-if="isReviewMode" color="info" class="ma-2" size="small">
            {{ t('flow.reviewModeLabel') }}
          </v-chip> -->
          <!-- formData coming from backend has less info than FormSubmissionData, the backend should fix this  -->
          <PluginFormRenderer
                              :key="`${currentForm._id}-${locale}`"
                              :template-id="currentForm.formTemplateId || currentForm._id || ''"
                              :model-value="(currentForm.patientFormData as any) || {}"
                              :locale="locale"
                              :context="formContext"
                              :is-review-mode="isReviewMode"
                              :show-navigation="!isReviewMode && !isFinalized"
                              :can-go-previous="currentFormIndex > 0"
                              :previous-label="t('common.previous')"
                              :next-label="currentFormIndex === forms.length - 1 ? t('flow.finishAndClose') : t('common.next')"
                              @update:model-value="(data) => processFormData(data, currentFormIndex)"
                              @submit="submitForm"
                              @next="submitForm"
                              @previous="gotoPreviousForm"
                              @saveAndGoToPreviousForm="saveAndGoToPreviousForm"
                              @saveAndGoToNextForm="saveAndGoToNextForm" />
        </v-card>
      </transition>
    </v-container>
  </v-container>
</template>

<style scoped>
.loading-container {
  display: flex;
  justify-content: center;
  align-items: center;
  height: 100vh;
}

.progress-bar-container {
  position: fixed;
  top: 50px;
  left: 50%;
  transform: translateX(-50%);
  width: 100%;
  z-index: 1;
  display: flex;
  justify-content: center;
}

.language-selector-floating {
  position: fixed;
  top: 0;
  right: 30%;
  z-index: 10;
  background: white;
  border-radius: 4px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
  opacity: 0.8;
}

@media (max-width: 960px) {
  .language-selector-floating {
    position: static;
    display: flex;
    justify-content: flex-end;
    padding: 8px 12px 0;
    margin-bottom: 4px;
    background: transparent;
    box-shadow: none;
    opacity: 1;
    z-index: auto;
  }
}

.small-container {
  height: 80px;
  overflow-y: auto;
}

.success-message {
  text-align: center;
  font-size: 2rem;
  margin-top: 20px;
}

.celebration-card {
  padding-top: 1.5rem;
  padding-bottom: 1.5rem;
}

.celebration-fireworks {
  font-size: clamp(2rem, 5vw, 3rem);
  margin-bottom: 1rem;
  letter-spacing: 0.25rem;
}

.celebration-copy {
  font-size: clamp(1rem, 2.6vw, 1.3rem);
  line-height: 1.5;
  margin: 0 auto;
  max-width: 34rem;
}

.slide-down-enter-active {
  transition: transform 0.5s ease-out;
}

.slide-down-leave-active {
  transition: transform 0.5s ease-in;
}

.slide-down-enter,
.slide-down-leave-to {
  transform: translateY(-100%);
}
</style>
