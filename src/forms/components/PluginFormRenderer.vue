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
import { computed, onMounted, ref, markRaw, watch, provide } from 'vue'
import { getFormPlugin } from '../registry'
import type { FormSubmissionData, FormPlugin, FormComponentContext } from '../types'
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
  // Preserve the initial beginFill timestamp
  emit('update:modelValue', {
    ...value,
    beginFill: initialBeginFill.value || value.beginFill || new Date(),
    comments: [...formComments.value],
  })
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
  if (pluginExists.value) {
    console.log(`[PluginFormRenderer] Loaded plugin: ${plugin.value?.metadata.name}`)
  } else {
    console.error(`[PluginFormRenderer] Plugin not found: ${props.templateId}`)
  }

  // Initialize beginFill if this is a new form
  if (!props.modelValue?.beginFill && !initialBeginFill.value) {
    initialBeginFill.value = new Date()
    console.log(`[PluginFormRenderer] Form opened at: ${initialBeginFill.value.toISOString()}`)
  }
})
</script>

<template>
  <div class="plugin-form-renderer">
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
          <span class="text-subtitle-2">{{ t('forms.viewMode.label') }}</span>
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
            <v-btn value="standard" size="small">
              <v-icon class="mr-1" size="18">mdi-view-list</v-icon>
              <span class="view-mode-label">{{ t('forms.viewMode.standard') }}</span>
            </v-btn>
            <v-btn value="carousel" size="small">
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
            elevation="2">
      <v-card-title class="d-flex align-center py-2 bg-grey-lighten-5">
        <v-icon class="mr-2" size="small">mdi-file-document-multiple</v-icon>
        <span class="text-subtitle-1">Form Version</span>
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
          <span class="text-body-2">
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
      <div class="text-h6">Form Not Available</div>
      <div>{{ errorMessage }}</div>
      <div class="text-caption mt-2">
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
               @submit="emit('submit')"
               @saveAndGoToPreviousForm="emit('saveAndGoToPreviousForm')"
               @saveAndGoToNextForm="emit('saveAndGoToNextForm')" />

    <div v-if="shouldShowStandardNavigation" class="d-flex justify-space-between mt-4">
      <v-btn
             variant="outlined"
             color="primary"
             :disabled="!canGoPrevious"
             @click="emit('previous')">
        {{ previousLabel }}
      </v-btn>

      <v-btn
             color="primary"
             variant="flat"
             :disabled="!canGoNext"
             @click="emit('next')">
        {{ nextLabel }}
      </v-btn>
    </div>

    <!-- Fallback: loading state (shouldn't happen with eager loading) -->
    <!-- <div v-else class="text-center pa-4">
      <v-progress-circular indeterminate color="primary" />
      <div class="mt-2 text-caption">Loading form...</div>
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
