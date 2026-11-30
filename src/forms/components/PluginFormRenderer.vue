/**
* Plugin Form Renderer
*
* Generic component that renders any form plugin.
* Loads the appropriate plugin based on templateId and renders it.
*
* DATA FLOW:
* 1. Receives modelValue as PatientFormData (which may be null from backend)
* 2. If null, initializes empty PatientFormData using plugin's getInitialData()
* 3. Extracts rawFormData and passes it to the form component
* 4. Form component emits PatientFormData with structure:
* {
* rawFormData: FormQuestions, // The actual form answers
* subscales?: { [key: string]: SubscaleScore | null }, // Calculated scoring per subscale
* totalScore?: SubscaleScore | null, // Total score
* fillStatus: "draft" | "incomplete" | "complete", // Form completion status
* completedAt: Date | null, // Timestamp when completed
* beginFill: Date | null // Timestamp when form filling began
* }
* 5. Emits this structure to parent components
* 6. Parent components send this to backend API which stores it in patientFormData field
*/

<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, markRaw, watch, provide } from 'vue'
import { getFormPlugin } from '../registry'
import type { FormSubmissionData, FormPlugin, FormComponentContext, QuestionLifecycleEvent } from '../types'
import { useFormViewMode } from '../composables/useFormViewMode'
import type { FormAnswerComment } from '@/types/backend/scoring'
import FormVersionHistory from '@/components/forms/FormVersionHistory.vue'
import FormVersionDiff from '@/components/forms/FormVersionDiff.vue'
import LanguageSelector from '@/components/LanguageSelector.vue'
import { useI18n } from 'vue-i18n'
import { useUserStore } from '@/stores/userStore'
import { formVersionService } from '@/services/formVersionService'

interface Props {
  /** Form template ID (matches plugin metadata.id) */
  templateId: string

  /** Current form data - PatientFormData structure (may be null) */
  modelValue: FormSubmissionData | null

  /** Whether the form is read-only */
  readonly?: boolean

  /** Current locale */
  locale?: string

  /** Form ID for version controls (required for version controls) */
  formId?: string

  /** Whether to show version controls */
  showVersionControls?: boolean

  /** Current form version number */
  currentVersion?: number

  /** Viewing a specific historical version */
  viewingVersion?: number | null

  /** Optional contextual data supplied by the host view */
  context?: FormComponentContext

  /** Whether to show standard-mode navigation buttons for the host flow */
  showNavigation?: boolean

  /** Whether to suppress form-internal navigation controls */
  hideNavigation?: boolean

  /** Whether the patient is reviewing previously filled forms instead of completing a new one */
  isReviewMode?: boolean

  /** Whether the previous action is available */
  canGoPrevious?: boolean

  /** Whether the next action is available */
  canGoNext?: boolean

  /** Label shown on the previous button */
  previousLabel?: string

  /** Label shown on the next button */
  nextLabel?: string
}

const props = withDefaults(defineProps<Props>(), {
  readonly: false,
  locale: 'en',
  modelValue: null,
  showVersionControls: false,
  currentVersion: 1,
  viewingVersion: null,
  context: undefined,
  showNavigation: false,
  hideNavigation: false,
  isReviewMode: false,
  canGoPrevious: false,
  canGoNext: true,
  previousLabel: 'Previous',
  nextLabel: 'Next'
})

interface Emits {
  (e: 'update:modelValue', value: FormSubmissionData): void
  (e: 'viewVersion', version: number): void
  (e: 'compareVersions', v1: number, v2: number): void
  (e: 'versionRestored'): void
  (e: 'submit'): void
  (e: 'next'): void
  (e: 'previous'): void
  (e: 'saveAndGoToPreviousForm'): void
  (e: 'saveAndGoToNextForm'): void
}

const emit = defineEmits<Emits>()

// View mode management
const { viewMode } = useFormViewMode()
const { t } = useI18n()

// Provide view mode to form components so they can render carousel internally
provide('formViewMode', viewMode)

// Get user store for permission checks
const userStore = useUserStore()
const hasSetInitialViewMode = ref(false)
const isPatientView = computed(() => !userStore.isAuthenticated() || userStore.isKioskUser())

watch(isPatientView, (patientView) => {
  if (hasSetInitialViewMode.value) return
  viewMode.value = patientView ? 'carousel' : 'standard'
  hasSetInitialViewMode.value = true
}, { immediate: true })

// Store the initial beginFill timestamp when form is first loaded
const initialBeginFill = ref<Date | null>(null)

// Version controls state
const showDiffDialog = ref(false)
const diffVersion1 = ref(0)
const diffVersion2 = ref(0)
const versionLoading = ref(false)
const activeViewingVersion = ref<number | null>(props.viewingVersion)
const historicalSubmissionData = ref<FormSubmissionData | null>(null)
const formComments = ref<FormAnswerComment[]>([])
const pendingQuestionLifecycle = ref<Record<string, Partial<TimingEntry>>>({})
const lastShownQuestionKey = ref<string | null>(null)

type TimingEntry = {
  openedAt: string | null
  answeredAt: string | null
  savedAt: string | null
  activeDurationMs: number
}

const buildEmptyTiming = (): {
  introduction: TimingEntry
  questions: Record<string, TimingEntry>
  form: TimingEntry
  activeDurationMs: number
  startedAt: string
  completedAt: string | null
} => ({
  introduction: { openedAt: null, answeredAt: null, savedAt: null, activeDurationMs: 0 },
  questions: {},
  form: { openedAt: null, answeredAt: null, savedAt: null, activeDurationMs: 0 },
  activeDurationMs: 0,
  startedAt: new Date().toISOString(),
  completedAt: null,
})

const normalizeTimingEntry = (value: unknown): TimingEntry => {
  if (!value || typeof value !== 'object') return { openedAt: null, answeredAt: null, savedAt: null, activeDurationMs: 0 }

  const candidate = value as Record<string, unknown>
  return {
    openedAt: candidate.openedAt ? String(candidate.openedAt) : null,
    answeredAt: candidate.answeredAt ? String(candidate.answeredAt) : null,
    savedAt: candidate.savedAt ? String(candidate.savedAt) : null,
    activeDurationMs: typeof candidate.activeDurationMs === 'number' ? candidate.activeDurationMs : 0,
  }
}

const normalizeTimingState = (value: unknown) => {
  const base = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}
  const next = { ...buildEmptyTiming(), ...base }

  next.introduction = normalizeTimingEntry(base.introduction)
  next.form = normalizeTimingEntry(base.form)
  next.questions = Object.fromEntries(
    Object.entries((base.questions as Record<string, unknown>) ?? {}).map(([key, entry]) => [key, normalizeTimingEntry(entry)]),
  )

  next.activeDurationMs = typeof base.activeDurationMs === 'number' ? base.activeDurationMs : 0
  next.startedAt = base.startedAt ? String(base.startedAt) : new Date().toISOString()
  next.completedAt = base.completedAt ? String(base.completedAt) : null

  return next
}

let activeTimingStartMs: number | null = null
let accumulatedActiveMs = 0

const syncActiveTimingState = () => {
  const now = Date.now()
  if (typeof document !== 'undefined' && document.visibilityState === 'visible' && !document.hidden) {
    if (activeTimingStartMs === null) {
      activeTimingStartMs = now
    }
  } else if (activeTimingStartMs !== null) {
    accumulatedActiveMs += now - activeTimingStartMs
    activeTimingStartMs = null
  }

  return accumulatedActiveMs + (activeTimingStartMs === null ? 0 : now - activeTimingStartMs)
}

const snapshotActiveTiming = (
  value: FormSubmissionData | null | undefined,
  fallbackTimingSource?: unknown,
) => {
  const timingSource = value?.formFillTimeData ?? value?.timeTracking ?? fallbackTimingSource
  const prior = normalizeTimingState(timingSource)
  const now = new Date().toISOString()
  const activeDurationMs = syncActiveTimingState()

  prior.activeDurationMs = activeDurationMs
  prior.form = { ...prior.form, openedAt: prior.form.openedAt ?? now, activeDurationMs }
  prior.introduction = { ...prior.introduction, openedAt: prior.introduction.openedAt ?? now }
  prior.startedAt = prior.startedAt ?? now

  return prior
}

type FormCommentDraft = {
  questionKey?: string | null
  questionLabel?: string | null
  content: string
}

type FormCommentContext = {
  comments: typeof formComments
  addComment: (draft: FormCommentDraft) => void
}

// Computed flags
const canViewVersions = computed(() =>
  userStore.hasRole('admin') || userStore.hasRole('doctor')
)

const isViewingOldVersion = computed(() =>
  activeViewingVersion.value !== null && activeViewingVersion.value < props.currentVersion
)

const effectiveModelValue = computed(() => {
  return historicalSubmissionData.value || props.modelValue
})

const normalizeComments = (comments: unknown): FormAnswerComment[] => {
  if (!Array.isArray(comments)) return []

  return comments
    .map((entry) => {
      if (!entry || typeof entry !== 'object') return null
      const candidate = entry as Record<string, unknown>
      const content = typeof candidate.content === 'string' ? candidate.content.trim() : ''
      if (!content) return null

      const createdAt = candidate.createdAt instanceof Date
        ? candidate.createdAt
        : typeof candidate.createdAt === 'string'
          ? candidate.createdAt
          : new Date().toISOString()

      return {
        questionKey: typeof candidate.questionKey === 'string' ? candidate.questionKey : null,
        questionLabel: typeof candidate.questionLabel === 'string' ? candidate.questionLabel : null,
        content,
        createdAt,
        createdByUserId: typeof candidate.createdByUserId === 'string' ? candidate.createdByUserId : null,
        createdByUsername: typeof candidate.createdByUsername === 'string' ? candidate.createdByUsername : null,
        source: candidate.source === 'staff' ? 'staff' : 'patient',
      } as FormAnswerComment
    })
    .filter((entry): entry is FormAnswerComment => entry !== null)
}

const deduplicateComments = (comments: FormAnswerComment[]): FormAnswerComment[] => {
  const deduplicated: FormAnswerComment[] = []
  const questionIndexByKey = new Map<string, number>()

  comments.forEach((comment) => {
    if (!comment.questionKey) {
      deduplicated.push(comment)
      return
    }

    const existingIndex = questionIndexByKey.get(comment.questionKey)
    if (existingIndex !== undefined) {
      deduplicated[existingIndex] = comment
      return
    }

    questionIndexByKey.set(comment.questionKey, deduplicated.length)
    deduplicated.push(comment)
  })

  return deduplicated
}

const hydrateCommentsFromModel = () => {
  formComments.value = deduplicateComments(normalizeComments(effectiveModelValue.value?.comments))
}

const buildSubmissionWithComments = (value: FormSubmissionData): FormSubmissionData => {
  return {
    ...value,
    comments: [...formComments.value],
  }
}

const addComment = (draft: FormCommentDraft) => {
  const content = draft.content.trim()
  if (!content || props.readonly || isViewingOldVersion.value) return

  const comment: FormAnswerComment = {
    questionKey: draft.questionKey ?? null,
    questionLabel: draft.questionLabel ?? null,
    content,
    createdAt: new Date().toISOString(),
    createdByUserId: null,
    createdByUsername: userStore.username || null,
    source: userStore.isAuthenticated() && !userStore.isKioskUser() ? 'staff' : 'patient',
  }

  const nextComments = [...formComments.value]
  if (comment.questionKey) {
    const existingIndex = nextComments.findIndex((entry) => entry.questionKey === comment.questionKey)
    if (existingIndex >= 0) {
      nextComments[existingIndex] = comment
    } else {
      nextComments.push(comment)
    }
  } else {
    nextComments.push(comment)
  }

  formComments.value = deduplicateComments(nextComments)

  const baseValue: FormSubmissionData = effectiveModelValue.value
    ? {
      ...effectiveModelValue.value,
      rawFormData: effectiveModelValue.value.rawFormData || formDataToPass.value,
      fillStatus: effectiveModelValue.value.fillStatus || 'draft',
      completedAt: effectiveModelValue.value.completedAt ?? null,
      beginFill: effectiveModelValue.value.beginFill ?? null,
    }
    : {
      rawFormData: formDataToPass.value,
      subscales: undefined,
      totalScore: null,
      fillStatus: 'draft',
      completedAt: null,
      beginFill: initialBeginFill.value || null,
      comments: [],
    }

  emit('update:modelValue', buildSubmissionWithComments(baseValue))
}

provide<FormCommentContext>('formCommentContext', {
  comments: formComments,
  addComment,
})

// Load the plugin without making it reactive (components shouldn't be reactive)
const pluginData = getFormPlugin(props.templateId)
const plugin = ref<FormPlugin | undefined>(pluginData ? markRaw(pluginData) : undefined)

// Check if plugin exists
const pluginExists = computed(() => plugin.value !== undefined)

// Get the component to render
const FormComponent = computed(() => plugin.value?.component)

// Extract or initialize form data
// If backend sends null, use plugin's getInitialData() to create empty structure
const formDataToPass = computed(() => {
  if (!plugin.value) return {}

  // If modelValue is null (new form), initialize with empty data
  if (!effectiveModelValue.value) {
    return plugin.value.getInitialData()
  }

  // If modelValue exists, extract rawFormData
  return effectiveModelValue.value.rawFormData || plugin.value.getInitialData()
})

watch(effectiveModelValue, (newValue) => {
  if (initialBeginFill.value) return

  if (newValue?.beginFill) {
    initialBeginFill.value = new Date(newValue.beginFill)
    return
  }

  initialBeginFill.value = new Date()
}, { immediate: true })

watch(effectiveModelValue, () => {
  hydrateCommentsFromModel()
}, { immediate: true, deep: true })

// Error message if plugin not found
const errorMessage = computed(() => {
  if (!pluginExists.value) {
    return `Form plugin not found for template ID: ${props.templateId}`
  }
  if (!FormComponent.value) {
    return `Form component missing for template ID: ${props.templateId}`
  }
  return null
})

const shouldShowStandardNavigation = computed(() => {
  return !props.hideNavigation && props.showNavigation && viewMode.value === 'standard' && !props.readonly && !isViewingOldVersion.value
})

// Handle model value updates from the form component
function handleModelUpdate(value: FormSubmissionData) {
  const existingTiming = effectiveModelValue.value?.formFillTimeData ?? effectiveModelValue.value?.timeTracking
  const nextTiming = snapshotActiveTiming(value, existingTiming)
  const rawData = value.rawFormData ?? {}
  const previousRawData = effectiveModelValue.value?.rawFormData ?? {}

  Object.entries(pendingQuestionLifecycle.value).forEach(([questionKey, pendingTiming]) => {
    const currentTiming = nextTiming.questions[questionKey] ?? { openedAt: null, answeredAt: null, savedAt: null, activeDurationMs: 0 }
    nextTiming.questions[questionKey] = {
      ...currentTiming,
      ...pendingTiming,
      activeDurationMs: currentTiming.activeDurationMs,
    }
  })
  pendingQuestionLifecycle.value = {}

  Object.entries(rawData).forEach(([sectionKey, sectionValue]) => {
    if (!sectionValue || typeof sectionValue !== 'object') return

    Object.entries(sectionValue as Record<string, unknown>).forEach(([questionKey, questionValue]) => {
      const questionKeyId = `${sectionKey}.${questionKey}`
      const previousSection = previousRawData[sectionKey as keyof typeof previousRawData]
      const previousValue = previousSection && typeof previousSection === 'object'
        ? (previousSection as Record<string, unknown>)[questionKey]
        : undefined
      const currentTiming = nextTiming.questions[questionKeyId] ?? { openedAt: null, answeredAt: null, savedAt: null, activeDurationMs: 0 }

      if (!currentTiming.openedAt) {
        currentTiming.openedAt = new Date().toISOString()
      }

      if (questionValue !== null && questionValue !== undefined && previousValue !== questionValue) {
        currentTiming.answeredAt = currentTiming.answeredAt ?? new Date().toISOString()
      }

      nextTiming.questions[questionKeyId] = currentTiming
    })
  })

  emit('update:modelValue', {
    ...value,
    beginFill: initialBeginFill.value || value.beginFill || new Date(),
    comments: [...formComments.value],
    formFillTimeData: {
      ...nextTiming,
      introduction: { ...nextTiming.introduction, openedAt: nextTiming.introduction.openedAt ?? new Date().toISOString() },
      form: { ...nextTiming.form, openedAt: nextTiming.form.openedAt ?? new Date().toISOString(), activeDurationMs: nextTiming.activeDurationMs },
    },
    timeTracking: {
      ...nextTiming,
      introduction: { ...nextTiming.introduction, openedAt: nextTiming.introduction.openedAt ?? new Date().toISOString() },
      form: { ...nextTiming.form, openedAt: nextTiming.form.openedAt ?? new Date().toISOString(), activeDurationMs: nextTiming.activeDurationMs },
    },
  })
}

function handleQuestionLifecycle(payload: QuestionLifecycleEvent) {
  if (props.readonly || isViewingOldVersion.value || !payload?.questionKey) return

  const timestamp = payload.timestamp ? new Date(payload.timestamp).toISOString() : new Date().toISOString()

  const updatePendingTiming = (questionKey: string, updater: (timing: Partial<TimingEntry>) => Partial<TimingEntry>) => {
    const currentPending = pendingQuestionLifecycle.value[questionKey] ?? {}
    pendingQuestionLifecycle.value[questionKey] = updater({ ...currentPending })
  }

  if (payload.event === 'shown') {
    if (lastShownQuestionKey.value && lastShownQuestionKey.value !== payload.questionKey) {
      updatePendingTiming(lastShownQuestionKey.value, (timing) => ({
        ...timing,
        savedAt: timestamp,
      }))
    }

    updatePendingTiming(payload.questionKey, (timing) => ({
      ...timing,
      openedAt: timing.openedAt ?? timestamp,
    }))

    lastShownQuestionKey.value = payload.questionKey
    return
  }

  if (payload.event === 'answered') {
    updatePendingTiming(payload.questionKey, (timing) => ({
      ...timing,
      answeredAt: timing.answeredAt ?? timestamp,
    }))
    return
  }

  if (payload.event === 'saved') {
    updatePendingTiming(payload.questionKey, (timing) => ({
      ...timing,
      savedAt: timestamp,
    }))
  }
}

// Handle version control events
async function handleViewVersion(version: number) {
  emit('viewVersion', version)

  if (!props.formId) return

  if (version === props.currentVersion) {
    activeViewingVersion.value = null
    historicalSubmissionData.value = null
    return
  }

  try {
    versionLoading.value = true
    const response = await formVersionService.getVersion(props.formId, version)
    if (response.success && response.responseObject) {
      const historicalData = response.responseObject.rawData as FormSubmissionData
      historicalSubmissionData.value = historicalData
      activeViewingVersion.value = version
    }
  } catch (error) {
    console.error('[PluginFormRenderer] Failed to load historical version:', error)
  } finally {
    versionLoading.value = false
  }
}

function handleCompareVersions(v1: number, v2: number) {
  diffVersion1.value = v1
  diffVersion2.value = v2
  showDiffDialog.value = true
  emit('compareVersions', v1, v2)
}

function handleVersionRestored() {
  activeViewingVersion.value = null
  historicalSubmissionData.value = null
  emit('versionRestored')
}

watch(() => props.viewingVersion, (newValue) => {
  activeViewingVersion.value = newValue
  if (newValue === null || newValue === props.currentVersion) {
    historicalSubmissionData.value = null
  }
})

// Log plugin load for debugging
onMounted(() => {
  const handleVisibilityChange = () => {
    syncActiveTimingState()
  }

  document.addEventListener('visibilitychange', handleVisibilityChange)
  window.addEventListener('blur', handleVisibilityChange)
  window.addEventListener('focus', handleVisibilityChange)

  if (pluginExists.value) {
    console.log(`[PluginFormRenderer] Loaded plugin: ${plugin.value?.metadata.name}`)
  } else {
    console.error(`[PluginFormRenderer] Plugin not found: ${props.templateId}`)
  }

  if (!props.modelValue?.beginFill && !initialBeginFill.value) {
    initialBeginFill.value = new Date()
    console.log(`[PluginFormRenderer] Form opened at: ${initialBeginFill.value.toISOString()}`)
  }

  const initialState = snapshotActiveTiming(props.modelValue)
  const emittedModelValue = effectiveModelValue.value ?? props.modelValue
  if (emittedModelValue) {
    emittedModelValue.formFillTimeData = {
      ...initialState,
      introduction: { ...initialState.introduction, openedAt: initialState.introduction.openedAt ?? new Date().toISOString() },
      form: { ...initialState.form, openedAt: initialState.form.openedAt ?? new Date().toISOString() },
    }
    emittedModelValue.timeTracking = {
      ...initialState,
      introduction: { ...initialState.introduction, openedAt: initialState.introduction.openedAt ?? new Date().toISOString() },
      form: { ...initialState.form, openedAt: initialState.form.openedAt ?? new Date().toISOString() },
    }
  }

  onBeforeUnmount(() => {
    document.removeEventListener('visibilitychange', handleVisibilityChange)
    window.removeEventListener('blur', handleVisibilityChange)
    window.removeEventListener('focus', handleVisibilityChange)
  })
})
</script>

<template>
  <div
       class="plugin-form-renderer"
       :id="`plugin-form-${templateId}`"
       :data-testid="`plugin-form-${templateId}`">
    <!-- View mode + locale controls share one compact header row -->
    <v-card
            v-if="pluginExists"
            class="mb-4"
            elevation="1">
      <v-card-text class="renderer-header pa-3 d-flex align-center justify-space-between gap-2">
        <div
             v-if="!readonly && !isViewingOldVersion"
             class="renderer-label d-flex align-center flex-shrink-0">
          <v-icon class="mr-2" size="small">mdi-view-dashboard</v-icon>
          <span class="text-title-small">{{ t('forms.viewMode.label') }}</span>
        </div>

        <div class="renderer-toolbar d-flex align-center ml-auto">
          <v-btn-toggle
                        v-if="!readonly && !isViewingOldVersion"
                        v-model="viewMode"
                        mandatory
                        density="compact"
                        variant="outlined"
                        divided
                        class="view-mode-toggle">
            <v-btn id="form-view-standard" data-testid="form-view-standard" value="standard" size="small">
              <v-icon class="mr-1" size="18">mdi-view-list</v-icon>
              <span class="view-mode-label">{{ t('forms.viewMode.standard') }}</span>
            </v-btn>
            <v-btn id="form-view-carousel" data-testid="form-view-carousel" value="carousel" size="small">
              <v-icon class="mr-1" size="18">mdi-view-carousel</v-icon>
              <span class="view-mode-label">{{ t('forms.viewMode.carousel') }}</span>
            </v-btn>
          </v-btn-toggle>

          <LanguageSelector class="language-selector-inline" />
        </div>
      </v-card-text>
    </v-card>

    <!-- Version Controls Header -->
    <v-card
            v-if="showVersionControls && canViewVersions && formId"
            class="mb-4"
            elevation="1">
      <v-card-title class="d-flex align-center py-2 bg-grey-lighten-5">
        <v-icon class="mr-2" size="small">mdi-file-document-multiple</v-icon>
        <span class="text-body-large">Form Version</span>
        <v-spacer />
        <v-chip
                size="small"
                :color="isViewingOldVersion ? 'warning' : 'success'"
                class="mr-2">
          v{{ activeViewingVersion ?? currentVersion }}
        </v-chip>
        <FormVersionHistory
                            v-if="formId"
                            :form-id="formId"
                            :current-version="currentVersion"
                            @view-version="handleViewVersion"
                            @compare-versions="handleCompareVersions"
                            @version-restored="handleVersionRestored" />
      </v-card-title>

      <!-- Old Version Banner -->
      <v-alert
               v-if="isViewingOldVersion"
               type="warning"
               variant="tonal"
               class="ma-0 rounded-0"
               density="compact">
        <div class="d-flex align-center">
          <v-icon class="mr-2" size="small">mdi-history</v-icon>
          <span class="text-body-medium">
            Viewing version {{ activeViewingVersion }} (current is {{ currentVersion }})
          </span>
          <v-spacer />
          <v-btn
                 size="small"
                 variant="text"
                 @click="handleViewVersion(currentVersion)">
            Return to Current
          </v-btn>
        </div>
      </v-alert>
    </v-card>

    <v-alert v-if="versionLoading" type="info" variant="tonal" class="mb-4">
      <v-progress-circular indeterminate size="18" class="mr-2" />
      Loading selected form version...
    </v-alert>

    <!-- Error state: plugin not found -->
    <v-alert
             v-if="errorMessage"
             type="error"
             variant="tonal"
             class="mb-4">
      <div class="text-title-large">Form Not Available</div>
      <div>{{ errorMessage }}</div>
      <div class="text-body-small mt-2">
        Please contact support if this problem persists.
      </div>
    </v-alert>

    <!-- Render the form plugin component -->
    <component
               v-else-if="FormComponent"
               :is="FormComponent"
               :model-value="formDataToPass"
               :readonly="readonly || isViewingOldVersion"
               :locale="locale"
               :context="context"
               :hide-navigation="hideNavigation"
               :is-review-mode="isReviewMode"
               @update:model-value="handleModelUpdate"
               @question-lifecycle="handleQuestionLifecycle"
               @submit="emit('submit')"
               @saveAndGoToPreviousForm="emit('saveAndGoToPreviousForm')"
               @saveAndGoToNextForm="emit('saveAndGoToNextForm')" />

    <div v-if="shouldShowStandardNavigation" class="d-flex justify-space-between mt-4">
      <v-btn
             variant="outlined"
             id="form-navigation-previous"
             data-testid="form-navigation-previous"
             color="primary"
             :disabled="!canGoPrevious"
             @click="emit('previous')">
        {{ previousLabel }}
      </v-btn>

      <v-btn
             color="primary"
             id="form-navigation-next"
             data-testid="form-navigation-next"
             variant="flat"
             :disabled="!canGoNext"
             @click="emit('next')">
        {{ nextLabel }}
      </v-btn>
    </div>

    <!-- Fallback: loading state (shouldn't happen with eager loading) -->
    <!-- <div v-else class="text-center pa-4">
      <v-progress-circular indeterminate color="primary" />
      <div class="mt-2 text-body-small">Loading form...</div>
    </div> -->

    <!-- Version Diff Dialog -->
    <FormVersionDiff
                     v-if="formId"
                     v-model="showDiffDialog"
                     :form-id="formId"
                     :version1="diffVersion1"
                     :version2="diffVersion2" />
  </div>
</template>

<style scoped>
.plugin-form-renderer {
  width: 100%;
}

.renderer-header {
  min-height: 52px;
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.renderer-label {
  display: inline-flex;
  align-items: center;
  white-space: nowrap;
}

.renderer-toolbar {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  flex-wrap: nowrap;
  white-space: nowrap;
}

.view-mode-toggle {
  display: inline-flex;
  align-items: center;
  flex-wrap: nowrap;
}

.language-selector-inline {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
}

@media (max-width: 600px) {
  .view-mode-label {
    display: none;
  }

  .renderer-header {
    align-items: center;
  }

  .renderer-toolbar {
    width: auto;
    justify-content: flex-end;
  }
}
</style>
