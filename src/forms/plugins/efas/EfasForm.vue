<script setup lang="ts">
import { computed, toRef, inject, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useForm } from '../../composables/useForm'
import { calculateScore } from './scoring'
import { translations } from './translations'
import FormQuestionNavigation from '../../components/FormQuestionNavigation.vue'
import FormCarouselNavigation from '../../components/FormCarouselNavigation.vue'
import FormIntroInfo from '../../../components/forms/FormIntroInfo.vue'
import type { FormComponentProps, FormComponentEvents, FormSubmissionData, FormCommentContext, QuestionLifecycleEvent } from '../../types'
import type { Ref } from 'vue'
import type { FormViewMode } from '../../composables/useFormViewMode'
import type { QuestionNavItem } from '../../components/FormQuestionNavigation.vue'
import { useWindowSize } from '@vueuse/core'

// Component props following the plugin interface
const props = withDefaults(defineProps<FormComponentProps>(), {
  readonly: false,
  locale: 'en'
})

// Component events
const emit = defineEmits<FormComponentEvents>()
const { t: tGlobal } = useI18n()

// Use the shared form composable
const { updateQuestion, getQuestion, t } = useForm({
  modelValue: toRef(props, 'modelValue'),
  calculateScore,
  translations,
  locale: toRef(props, 'locale'),
  emit: (event: string, ...args: unknown[]) => {
    if (event === 'update:modelValue') {
      emit('update:modelValue', args[0] as FormSubmissionData)
    } else if (event === 'question-lifecycle') {
      emit('question-lifecycle', args[0] as QuestionLifecycleEvent)
    }
  }
})


// Standard questions (q1-q6) - Required
const standardQuestions = computed(() => [
  { key: 'q1', section: 'standardfragebogen' },
  { key: 'q2', section: 'standardfragebogen' },
  { key: 'q3', section: 'standardfragebogen' },
  { key: 'q4', section: 'standardfragebogen' },
  { key: 'q5', section: 'standardfragebogen' },
  { key: 'q6', section: 'standardfragebogen' },
])

// Sport questions (s1-s4) - Optional
const sportQuestions = computed(() => [
  { key: 's1', section: 'sportfragebogen' },
  { key: 's2', section: 'sportfragebogen' },
  { key: 's3', section: 'sportfragebogen' },
  { key: 's4', section: 'sportfragebogen' },
])

// Check if a question is marked as N/A
function isNA(section: string, questionKey: string): boolean {
  const qData = getQuestion(section, questionKey)
  return qData === 'na'
}

// Toggle N/A status
function toggleNA(section: string, questionKey: string) {
  if (!props.readonly) {
    const qData = getQuestion(section, questionKey)
    const currentNA = qData === 'na'
    // Toggle between 'na' and null (unanswered)
    updateQuestion(section, questionKey, currentNA ? null : 'na')
  }
}

// Handle value update
function handleUpdate(section: string, questionKey: string, value: number) {
  if (!props.readonly) {
    // Set numeric value, clearing N/A status
    updateQuestion(section, questionKey, value)
  }
}

function hasAnsweredValue(section: string, questionKey: string): boolean {
  return getCurrentValue(section, questionKey) !== undefined
}

function activateSlider(
  section: string,
  questionKey: string,
  event?: PointerEvent | KeyboardEvent,
) {
  if (props.readonly || isNA(section, questionKey)) {
    return
  }

  if (!event || !(event.currentTarget instanceof HTMLElement)) {
    handleUpdate(section, questionKey, 0)
    return
  }

  const { left, width } = event.currentTarget.getBoundingClientRect()
  if (width <= 0 || !('clientX' in event)) {
    handleUpdate(section, questionKey, 0)
    return
  }

  const boundedOffset = Math.min(Math.max(event.clientX - left, 0), width)
  const value = Math.round((boundedOffset / width) * 4)
  handleUpdate(section, questionKey, value)
}

// Get current value for a question
function getCurrentValue(section: string, questionKey: string): number | undefined {
  const qData = getQuestion(section, questionKey)
  if (typeof qData === 'number') {
    return qData
  }
  // 'na' string or null returns undefined for slider display
  return undefined
}

// Get question label
function getQuestionLabel(section: string, questionKey: string): string {
  return t(`${section}.${questionKey}.label`)
}

// Get question description
function getQuestionDescription(section: string, questionKey: string): string {
  return t(`${section}.${questionKey}.description`)
}

// Get tick labels
function getTickLabels(section: string, questionKey: string): { low: string; high: string } {
  return {
    low: t(`${section}.${questionKey}.tickLabelLow`),
    high: t(`${section}.${questionKey}.tickLabelHigh`)
  }
}

// Carousel state and logic
const allQuestions = computed(() => [...standardQuestions.value, ...sportQuestions.value])
const currentQuestionIndex = ref(0)
const carouselModel = ref(0)

// Track original values to detect modifications
const originalValues = ref<Record<string, Record<string, number | undefined>>>({})
const hasInitializedOriginalValues = ref(false)

// Initialize original values from modelValue
watch(() => props.modelValue, () => {
  if (!hasInitializedOriginalValues.value) {
    allQuestions.value.forEach((question) => {
      if (!originalValues.value[question.section]) {
        originalValues.value[question.section] = {}
      }
      originalValues.value[question.section][question.key] = getCurrentValue(question.section, question.key)
    })
    hasInitializedOriginalValues.value = true
  }
}, { immediate: true })

const currentQuestion = computed(() => allQuestions.value[currentQuestionIndex.value])
const totalQuestions = computed(() => allQuestions.value.length)
const isLastQuestion = computed(() => currentQuestionIndex.value === totalQuestions.value - 1)
const isFirstQuestion = computed(() => currentQuestionIndex.value === 0)
const isCurrentQuestionAnswered = computed(() => {
  const question = currentQuestion.value
  if (!question) return false
  const value = getCurrentValue(question.section, question.key)
  return value !== undefined || isNA(question.section, question.key)
})

const allQuestionsAnswered = computed(() => {
  return allQuestions.value.every((q) => {
    const value = getCurrentValue(q.section, q.key)
    const na = isNA(q.section, q.key)
    return value !== undefined || na
  })
})

const answeredQuestions = computed(() => {
  return allQuestions.value.filter(q => {
    const value = getCurrentValue(q.section, q.key)
    const na = isNA(q.section, q.key)
    return value !== undefined || na
  }).length
})

const progress = computed(() => {
  if (totalQuestions.value === 0) return 0
  return Math.round(((currentQuestionIndex.value + 1) / totalQuestions.value) * 100)
})

// Check if a question has been modified
function isQuestionModified(section: string, questionKey: string): boolean {
  const current = getCurrentValue(section, questionKey)
  const original = originalValues.value[section]?.[questionKey]
  return current !== undefined && original !== undefined && current !== original
}

// Get color for a question based on its state
function getQuestionColor(section: string, questionKey: string, index: number): string {
  if (index === currentQuestionIndex.value) return 'green'
  if (isQuestionModified(section, questionKey)) return 'warning'
  const value = getCurrentValue(section, questionKey)
  const na = isNA(section, questionKey)
  if (value !== undefined || na) return 'success'
  return 'grey'
}

function goToNext() {
  if (!isLastQuestion.value) {
    currentQuestionIndex.value++
    carouselModel.value = currentQuestionIndex.value
  }
}

function goToPrevious() {
  if (!isFirstQuestion.value) {
    currentQuestionIndex.value--
    carouselModel.value = currentQuestionIndex.value
  }
}

function goToQuestion(index: number) {
  if (index >= 0 && index < totalQuestions.value) {
    currentQuestionIndex.value = index
    carouselModel.value = index
  }
}

watch(carouselModel, (newValue) => {
  if (newValue !== currentQuestionIndex.value) {
    currentQuestionIndex.value = newValue
  }
})

// Inject view mode from PluginFormRenderer
const viewMode = inject<Ref<FormViewMode>>('formViewMode', ref('standard'))
const isCarouselMode = computed(() => viewMode.value === 'carousel')
const { width } = useWindowSize()
const isSmallDevice = computed(() => width.value <= 960)
const showInfoDialog = ref(false)
const hasStartedCarousel = ref(props.readonly)
const hasSeenSportIntro = ref(false)
const showSportIntroCard = ref(false)

const isCurrentQuestionSport = computed(() => currentQuestion.value?.section === 'sportfragebogen')
const shouldShowInitialIntro = computed(() => {
  return isCarouselMode.value && isSmallDevice.value && !props.readonly && !hasStartedCarousel.value
})
const shouldShowSportIntro = computed(() => {
  return isCarouselMode.value && isSmallDevice.value && !props.readonly && showSportIntroCard.value
})
const shouldShowCarouselContent = computed(() => !shouldShowInitialIntro.value && !shouldShowSportIntro.value)

const activeInfoTitle = computed(() => {
  if (isCurrentQuestionSport.value || shouldShowSportIntro.value) {
    return t('sportfragebogen.title')
  }
  return t('efas.title.description')
})
const activeInfoDescriptionTitle = computed(() => {
  if (isCurrentQuestionSport.value || shouldShowSportIntro.value) {
    return null
  }
  return t('efas.instructions.title')
})
const activeInfoDescription = computed(() => {
  if (isCurrentQuestionSport.value || shouldShowSportIntro.value) {
    return t('efas.sportQuestions.info')
  }
  return t('efas.instructions.description')
})

function startCarousel() {
  hasStartedCarousel.value = true
}

function continueFromSportIntro() {
  showSportIntroCard.value = false
}

watch(
  [isCarouselMode, isCurrentQuestionSport, hasStartedCarousel],
  ([carouselMode, sportSection, started]) => {
    if (!carouselMode || !sportSection || !started || props.readonly || hasSeenSportIntro.value) {
      return
    }
    hasSeenSportIntro.value = true
    showSportIntroCard.value = true
  }
)

const formCommentContext = inject<FormCommentContext | null>('formCommentContext', null)
const showCommentDialog = ref(false)
const commentDraft = ref('')

const currentQuestionKey = computed(() => currentQuestion.value?.key ?? null)
const hasCurrentQuestionComment = computed(() => {
  const key = currentQuestionKey.value
  const comments = Array.isArray(props.modelValue?.comments) ? props.modelValue.comments : []
  return key !== null && comments.some((comment) => comment && typeof comment === 'object' && (comment as { questionKey?: string | null }).questionKey === key)
})
const currentQuestionLabel = computed(() => {
  if (!currentQuestion.value) return null
  return getQuestionLabel(currentQuestion.value.section, currentQuestion.value.key)
})

const shownQuestions = new Set<string>()
const markQuestionShown = (questionKey: string) => {
  if (props.readonly || shownQuestions.has(questionKey)) return
  shownQuestions.add(questionKey)
  emit('question-lifecycle', {
    questionKey,
    event: 'shown',
    timestamp: new Date().toISOString(),
  })
}

watch(
  [isCarouselMode, shouldShowCarouselContent, currentQuestion],
  ([carouselMode, showCarouselContent, activeQuestion]) => {
    if (props.readonly) return

    if (!carouselMode) {
      allQuestions.value.forEach((question) => markQuestionShown(`${question.section}.${question.key}`))
      return
    }

    if (showCarouselContent && activeQuestion) {
      markQuestionShown(`${activeQuestion.section}.${activeQuestion.key}`)
    }
  },
  { immediate: true },
)

function openCommentDialog() {
  if (props.readonly || !formCommentContext) return
  commentDraft.value = ''
  showCommentDialog.value = true
}

function saveComment() {
  const content = commentDraft.value.trim()
  if (!content || !formCommentContext) return

  formCommentContext.addComment({
    questionKey: currentQuestionKey.value,
    questionLabel: currentQuestionLabel.value,
    content,
  })

  showCommentDialog.value = false
  commentDraft.value = ''
}

// Prepare navigation items for the navigation component
const navigationItems = computed<QuestionNavItem[]>(() => {
  return allQuestions.value.map((question, index) => ({
    index,
    color: getQuestionColor(question.section, question.key, index),
    title: getQuestionLabel(question.section, question.key)
  }))
})
</script>

<template>
  <div class="efas-container">
    <template v-if="!isCarouselMode">
      <h3 class="mb-4 title-text">{{ t('efas.title.description') }}</h3>

      <!-- Instructions -->
      <div class="mb-4 instructions-text text-grey">
        <p>
          <strong>{{ t('efas.instructions.title') }}:</strong>
          {{ t('efas.instructions.description') }}
        </p>
      </div>
    </template>

    <!-- Carousel View -->
    <div v-if="isCarouselMode" class="efas-carousel">
      <v-card v-if="shouldShowInitialIntro" class="mb-4" elevation="1">
        <v-card-text class="pa-6">
          <FormIntroInfo
                         :title="t('efas.title.description')"
                         :description-title="t('efas.instructions.title')"
                         :description="t('efas.instructions.description')"
                         :show-start-button="true"
                         :auto-start-seconds="15"
                         @start="startCarousel" />
        </v-card-text>
      </v-card>

      <v-card v-else-if="shouldShowSportIntro" class="mb-4" elevation="1">
        <v-card-text class="pa-6">
          <FormIntroInfo
                         :title="t('sportfragebogen.title')"
                         :description="t('efas.sportQuestions.info')"
                         :show-start-button="true"
                         :auto-start-seconds="15"
                         :action-label="tGlobal('common.next')"
                         @start="continueFromSportIntro" />
        </v-card-text>
      </v-card>

      <!-- Progress Header -->
      <v-card v-if="shouldShowCarouselContent" class="mb-4" elevation="1">
        <v-card-text class="pa-3">
          <div class="d-flex align-center justify-space-between mb-2">
            <span class="text-title-small font-weight-bold">
              {{ tGlobal('forms.carousel.questionProgress', {
                current: currentQuestionIndex + 1,
                total: totalQuestions,
              }) }}
            </span>
            <div class="d-flex align-center ga-2">
              <span class="text-body-small text-medium-emphasis">
                {{ tGlobal('forms.carousel.answeredProgress', {
                  answered: answeredQuestions,
                  total: totalQuestions,
                }) }}
              </span>
              <v-btn
                     icon
                     variant="text"
                     size="x-small"
                     :title="tGlobal('forms.intro.openInfo')"
                     @click="showInfoDialog = true">
                <v-icon size="18">mdi-information-outline</v-icon>
              </v-btn>
            </div>
          </div>
          <v-progress-linear
                             :model-value="progress"
                             color="primary"
                             height="8"
                             rounded />
        </v-card-text>
      </v-card>

      <!-- Question Navigation Dots (Mobile) -->
      <!-- <FormQuestionNavigation
                              v-if="shouldShowCarouselContent && totalQuestions > 1 && !props.hideNavigation"
                              :questions="navigationItems"
                              :current-index="currentQuestionIndex"
                              variant="dots"
                              @navigate="goToQuestion" /> -->


      <!-- Carousel -->
      <div v-if="shouldShowCarouselContent && currentQuestion" class="form-carousel">
        <v-card class="question-carousel-card" elevation="1">
          <v-card-title class="text-title-large pa-4 bg-primary text-white">
            <div class="d-flex align-center">
              <v-avatar size="32" color="white" class="text-primary mr-3 flex-shrink-0">
                <span class="font-weight-bold">{{ currentQuestionIndex + 1 }}</span>
              </v-avatar>
              <div class="flex-1" style="word-break: break-word; white-space: normal; line-height: 1.4;">
                {{ getQuestionLabel(currentQuestion.section, currentQuestion.key) }}
              </div>
            </div>
          </v-card-title>

          <v-card-text class="pa-2">
            <!-- N/A Checkbox -->
            <div class="mb-2">
              <v-checkbox
                          :model-value="isNA(currentQuestion.section, currentQuestion.key)"
                          @update:model-value="toggleNA(currentQuestion.section, currentQuestion.key)"
                          :disabled="readonly"
                          :label="t('efas.notApplicable')"
                          density="comfortable"
                          color="primary"
                          hide-details />
            </div>

            <!-- Slider -->
            <v-slider
                      v-if="hasAnsweredValue(currentQuestion.section, currentQuestion.key)"
                      :model-value="getCurrentValue(currentQuestion.section, currentQuestion.key)"
                      :readonly="readonly"
                      :disabled="isNA(currentQuestion.section, currentQuestion.key) || readonly"
                      :min="0"
                      :max="4"
                      :step="1"
                      thumb-label="always"
                      color="primary"
                      track-color="grey-lighten-2"
                      @update:model-value="(value) => handleUpdate(currentQuestion.section, currentQuestion.key, value as number)"
                      class="mt-1 mb-1" />
            <div
                 v-else
                 class="slider-activation-track mt-1 mb-1"
                 :class="{ 'slider-activation-track--disabled': isNA(currentQuestion.section, currentQuestion.key) || readonly }"
                 role="button"
                 :tabindex="isNA(currentQuestion.section, currentQuestion.key) || readonly ? -1 : 0"
                 :aria-disabled="isNA(currentQuestion.section, currentQuestion.key) || readonly"
                 :aria-label="getQuestionLabel(currentQuestion.section, currentQuestion.key)"
                 @pointerdown="activateSlider(currentQuestion.section, currentQuestion.key, $event)"
                 @keydown.enter.prevent="handleUpdate(currentQuestion.section, currentQuestion.key, 0)"
                 @keydown.space.prevent="handleUpdate(currentQuestion.section, currentQuestion.key, 0)" />

            <div class="d-flex justify-space-between">
              <span class="bigger">0 - {{ getTickLabels(currentQuestion.section, currentQuestion.key).low }}</span>
              <span class="bigger">4 - {{ getTickLabels(currentQuestion.section, currentQuestion.key).high }}</span>
            </div>
          </v-card-text>

          <!-- Navigation Footer -->
          <FormCarouselNavigation
                                  v-if="!props.hideNavigation"
                                  :is-first-question="isFirstQuestion"
                                  :is-last-question="isLastQuestion"
                                  :is-current-question-answered="isCurrentQuestionAnswered"
                                  :all-questions-answered="allQuestionsAnswered"
                                  :is-review-mode="props.isReviewMode"
                                  :has-current-question-comment="hasCurrentQuestionComment"
                                  :readonly="readonly"
                                  :total-questions="totalQuestions"
                                  @previous="goToPrevious"
                                  @next="goToNext"
                                  @comment="openCommentDialog"
                                  @submit="emit('submit')"
                                  @saveAndGoToPreviousForm="emit('saveAndGoToPreviousForm')"
                                  @saveAndGoToNextForm="emit('saveAndGoToNextForm')" />
        </v-card>
      </div>

      <v-dialog v-model="showCommentDialog" max-width="560">
        <v-card>
          <v-card-title>{{ tGlobal('forms.comments.dialogTitle') }}</v-card-title>
          <v-card-text>
            <p class="text-body-medium mb-3">
              <strong>{{ tGlobal('forms.comments.question') }}:</strong>
              {{ currentQuestionKey || tGlobal('forms.comments.formLevel') }}
            </p>
            <v-textarea
                        v-model="commentDraft"
                        :label="tGlobal('forms.comments.content')"
                        :hint="tGlobal('forms.comments.hint')"
                        persistent-hint
                        rows="4"
                        maxlength="1000"
                        counter
                        auto-grow />
          </v-card-text>
          <v-card-actions>
            <v-spacer />
            <v-btn variant="text" @click="showCommentDialog = false">{{ tGlobal('buttons.cancel') }}</v-btn>
            <v-btn color="primary" :disabled="commentDraft.trim().length === 0" @click="saveComment">
              {{ tGlobal('buttons.save') }}
            </v-btn>
          </v-card-actions>
        </v-card>
      </v-dialog>

      <v-dialog v-model="showInfoDialog" max-width="760">
        <v-card>
          <v-card-title class="d-flex align-center">
            <span>{{ tGlobal('forms.intro.dialogTitle') }}</span>
            <v-spacer />
            <v-btn icon variant="text" size="small" @click="showInfoDialog = false">
              <v-icon>mdi-close</v-icon>
            </v-btn>
          </v-card-title>
          <v-card-text class="pt-2 pb-6">
            <FormIntroInfo
                           :title="activeInfoTitle"
                           :description-title="activeInfoDescriptionTitle"
                           :description="activeInfoDescription" />
          </v-card-text>
        </v-card>
      </v-dialog>

      <!-- Desktop Sidebar -->
      <FormQuestionNavigation
                              v-if="shouldShowCarouselContent && !props.hideNavigation"
                              :questions="navigationItems"
                              :current-index="currentQuestionIndex"
                              :show-titles="true"
                              variant="list"
                              :title="tGlobal('forms.carousel.allQuestions')"
                              @navigate="goToQuestion" />
    </div>

    <!-- Standard View -->
    <template v-else>
      <!-- Standard Questions Section (Required) -->
      <div class="section-container mb-6">
        <h4 class="section-title mb-4">{{ t('standardfragebogen.title') }}</h4>

        <!-- Mobile card-based layout -->
        <div class="mobile-layout">
          <v-card
                  v-for="(question, questionIndex) in standardQuestions"
                  :key="question.key"
                  class="question-card"
                  elevation="1">
            <v-card-title class="card-header">
              <span class="card-number">{{ questionIndex + 1 }}</span>
              <div class="card-title-text">{{ getQuestionLabel(question.section, question.key) }}</div>
            </v-card-title>

            <v-card-text class="card-options">
              <div class="slider-container">
                <div class="slider-header">
                  <v-checkbox
                              :model-value="isNA(question.section, question.key)"
                              @update:model-value="toggleNA(question.section, question.key)"
                              :disabled="readonly"
                              :label="t('efas.notApplicable')"
                              density="compact"
                              hide-details />
                </div>
                <v-slider
                          v-if="hasAnsweredValue(question.section, question.key)"
                          :model-value="getCurrentValue(question.section, question.key)"
                          :min="0"
                          :max="4"
                          :step="1"
                          :disabled="isNA(question.section, question.key) || readonly"
                          :readonly="readonly"
                          @update:model-value="(value) => handleUpdate(question.section, question.key, value as number)"
                          class="mobile-slider"
                          hide-details
                          thumb-label="always" />
                <div
                     v-else
                     class="slider-activation-track mobile-slider"
                     :class="{ 'slider-activation-track--disabled': isNA(question.section, question.key) || readonly }"
                     role="button"
                     :tabindex="isNA(question.section, question.key) || readonly ? -1 : 0"
                     :aria-disabled="isNA(question.section, question.key) || readonly"
                     :aria-label="getQuestionLabel(question.section, question.key)"
                     @pointerdown="activateSlider(question.section, question.key, $event)"
                     @keydown.enter.prevent="handleUpdate(question.section, question.key, 0)"
                     @keydown.space.prevent="handleUpdate(question.section, question.key, 0)" />
              </div>
              <div class="tick-labels mt-2">
                <span class="tick-label-low">0 - {{ getTickLabels(question.section, question.key).low }}</span>
                <span class="tick-label-high">4 - {{ getTickLabels(question.section, question.key).high }}</span>
              </div>
            </v-card-text>
          </v-card>
        </div>

        <!-- Desktop table layout -->
        <div class="table-wrapper">
          <div class="desktop-layout">
            <div
                 v-for="(question, questionIndex) in standardQuestions"
                 :key="question.key"
                 class="question-row">
              <div class="question-info">
                <div class="question-number">{{ questionIndex + 1 }}.</div>
                <div class="question-text">
                  <div class="question-label">{{ getQuestionLabel(question.section, question.key) }}</div>
                  <div class="question-description question-description-desktop text-grey">
                    {{ getQuestionDescription(question.section, question.key) }}
                  </div>
                </div>
              </div>
              <div class="question-controls">
                <div class="slider-wrapper">
                  <div class="slider-header-desktop">
                    <v-checkbox
                                :model-value="isNA(question.section, question.key)"
                                @update:model-value="toggleNA(question.section, question.key)"
                                :disabled="readonly"
                                :label="t('efas.notApplicable')"
                                density="compact"
                                hide-details
                                class="na-checkbox" />
                  </div>
                  <v-slider
                            v-if="hasAnsweredValue(question.section, question.key)"
                            :model-value="getCurrentValue(question.section, question.key)"
                            :min="0"
                            :max="4"
                            :step="1"
                            :disabled="isNA(question.section, question.key) || readonly"
                            :readonly="readonly"
                            @update:model-value="(value) => handleUpdate(question.section, question.key, value as number)"
                            class="desktop-slider"
                            hide-details
                            thumb-label="always" />
                  <div
                       v-else
                       class="slider-activation-track desktop-slider"
                       :class="{ 'slider-activation-track--disabled': isNA(question.section, question.key) || readonly }"
                       role="button"
                       :tabindex="isNA(question.section, question.key) || readonly ? -1 : 0"
                       :aria-disabled="isNA(question.section, question.key) || readonly"
                       :aria-label="getQuestionLabel(question.section, question.key)"
                       @pointerdown="activateSlider(question.section, question.key, $event)"
                       @keydown.enter.prevent="handleUpdate(question.section, question.key, 0)"
                       @keydown.space.prevent="handleUpdate(question.section, question.key, 0)" />
                  <div class="tick-labels-desktop">
                    <span class="tick-label-low">0 - {{ getTickLabels(question.section, question.key).low }}</span>
                    <span class="tick-label-high">4 - {{ getTickLabels(question.section, question.key).high }}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Sport Questions Section (Optional) -->
      <div class="section-container">
        <h4 class="section-title mb-2">{{ t('sportfragebogen.title') }}</h4>
        <v-alert type="info" variant="tonal" class="mb-4" density="compact">
          {{ t('efas.sportQuestions.info') }}
        </v-alert>

        <!-- Mobile card-based layout -->
        <div class="mobile-layout">
          <v-card
                  v-for="(question, questionIndex) in sportQuestions"
                  :key="question.key"
                  class="question-card"
                  elevation="1">
            <v-card-title class="card-header">
              <span class="card-number">S{{ questionIndex + 1 }}</span>
              <div class="card-title-text">{{ getQuestionLabel(question.section, question.key) }}</div>
            </v-card-title>
            <v-card-subtitle class="px-4 pt-2 question-description-text">
              {{ getQuestionDescription(question.section, question.key) }}
            </v-card-subtitle>
            <v-card-text class="card-options">
              <div class="slider-container">
                <div class="slider-header">
                  <v-checkbox
                              :model-value="isNA(question.section, question.key)"
                              @update:model-value="toggleNA(question.section, question.key)"
                              :disabled="readonly"
                              :label="t('efas.notApplicable')"
                              density="compact"
                              hide-details />
                </div>
                <v-slider
                          v-if="hasAnsweredValue(question.section, question.key)"
                          :model-value="getCurrentValue(question.section, question.key)"
                          :min="0"
                          :max="4"
                          :step="1"
                          :disabled="isNA(question.section, question.key) || readonly"
                          :readonly="readonly"
                          @update:model-value="(value) => handleUpdate(question.section, question.key, value as number)"
                          class="mobile-slider"
                          hide-details
                          thumb-label="always" />
                <div
                     v-else
                     class="slider-activation-track mobile-slider"
                     :class="{ 'slider-activation-track--disabled': isNA(question.section, question.key) || readonly }"
                     role="button"
                     :tabindex="isNA(question.section, question.key) || readonly ? -1 : 0"
                     :aria-disabled="isNA(question.section, question.key) || readonly"
                     :aria-label="getQuestionLabel(question.section, question.key)"
                     @pointerdown="activateSlider(question.section, question.key, $event)"
                     @keydown.enter.prevent="handleUpdate(question.section, question.key, 0)"
                     @keydown.space.prevent="handleUpdate(question.section, question.key, 0)" />
              </div>
              <div class="tick-labels mt-2">
                <span class="tick-label-low">0 - {{ getTickLabels(question.section, question.key).low }}</span>
                <span class="tick-label-high">4 - {{ getTickLabels(question.section, question.key).high }}</span>
              </div>
            </v-card-text>
          </v-card>
        </div>

        <!-- Desktop table layout -->
        <div class="table-wrapper">
          <div class="desktop-layout">
            <div
                 v-for="(question, questionIndex) in sportQuestions"
                 :key="question.key"
                 class="question-row">
              <div class="question-info">
                <div class="question-number">S{{ questionIndex + 1 }}.</div>
                <div class="question-text">
                  <div class="question-label">{{ getQuestionLabel(question.section, question.key) }}</div>
                  <div class="question-description question-description-desktop text-grey">
                    {{ getQuestionDescription(question.section, question.key) }}
                  </div>
                </div>
              </div>
              <div class="question-controls">
                <div class="slider-wrapper">
                  <div class="slider-header-desktop">
                    <v-checkbox
                                :model-value="isNA(question.section, question.key)"
                                @update:model-value="toggleNA(question.section, question.key)"
                                :disabled="readonly"
                                :label="t('efas.notApplicable')"
                                density="compact"
                                hide-details
                                class="na-checkbox" />
                  </div>
                  <v-slider
                            v-if="hasAnsweredValue(question.section, question.key)"
                            :model-value="getCurrentValue(question.section, question.key)"
                            :min="0"
                            :max="4"
                            :step="1"
                            :disabled="isNA(question.section, question.key) || readonly"
                            :readonly="readonly"
                            @update:model-value="(value) => handleUpdate(question.section, question.key, value as number)"
                            class="desktop-slider"
                            hide-details
                            thumb-label="always" />
                  <div
                       v-else
                       class="slider-activation-track desktop-slider"
                       :class="{ 'slider-activation-track--disabled': isNA(question.section, question.key) || readonly }"
                       role="button"
                       :tabindex="isNA(question.section, question.key) || readonly ? -1 : 0"
                       :aria-disabled="isNA(question.section, question.key) || readonly"
                       :aria-label="getQuestionLabel(question.section, question.key)"
                       @pointerdown="activateSlider(question.section, question.key, $event)"
                       @keydown.enter.prevent="handleUpdate(question.section, question.key, 0)"
                       @keydown.space.prevent="handleUpdate(question.section, question.key, 0)" />
                  <div class="tick-labels-desktop">
                    <span class="tick-label-low">0 - {{ getTickLabels(question.section, question.key).low }}</span>
                    <span class="tick-label-high">4 - {{ getTickLabels(question.section, question.key).high }}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Complete Button for Standard View -->
      <div
           v-if="allQuestionsAnswered && !readonly && !props.hideNavigation && !props.isReviewMode"
           class="mt-6 d-flex justify-center">
        <v-btn
               variant="elevated"
               color="success"
               size="large"
               prepend-icon="mdi-check-circle"
               @click="emit('submit')">
          {{ tGlobal('buttons.complete') }}
        </v-btn>
      </div>
    </template>
  </div>
</template>

<style scoped>
.efas-container {
  max-width: 1200px;
  margin: 0 auto;
  /* padding: 1rem; */
}

.section-container {
  margin-bottom: 2rem;
}

.section-title {
  font-size: 1.25rem;
  font-weight: 600;
  color: rgb(var(--v-theme-primary));
}

/* Mobile Layout (Cards) */
.mobile-layout {
  display: block;
}

.question-card {
  margin-bottom: 1rem;
}

.card-header {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  padding: 1rem;
  background-color: rgba(var(--v-theme-primary), 0.05);
}

.card-number {
  flex-shrink: 0;
  width: 2rem;
  height: 2rem;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: rgb(var(--v-theme-primary));
  color: white;
  border-radius: 50%;
  font-weight: 600;
  font-size: 0.875rem;
}

.card-title-text {
  flex: 1;
  font-size: 1rem;
  line-height: 1.4;
}

.card-options {
  padding: 1rem;
}

.slider-container {
  margin-bottom: 1rem;
}

.slider-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.75rem;
}

.slider-header-desktop {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.75rem;
}

.slider-value-display {
  text-align: center;
  font-size: 1.5rem;
  font-weight: 600;
  color: rgb(var(--v-theme-primary));
  margin-bottom: 0.5rem;
}

.mobile-slider {
  margin-bottom: 0.5rem;
}

.slider-activation-track {
  position: relative;
  min-height: 32px;
  cursor: pointer;
}

.slider-activation-track::before {
  content: '';
  position: absolute;
  top: 50%;
  left: 0;
  right: 0;
  height: 4px;
  border-radius: 999px;
  background-color: rgb(var(--v-theme-grey-lighten-3, 224 224 224));
  transform: translateY(-50%);
}

.slider-activation-track:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: 4px;
  border-radius: 4px;
}

.slider-activation-track--disabled {
  cursor: default;
  opacity: 0.6;
}

.tick-labels {
  display: flex;
  justify-content: space-between;
  font-size: 0.75rem;
  color: rgba(0, 0, 0, 0.6);
  margin-top: 0.5rem;
}

.tick-label-low {
  font-style: italic;
}

.tick-label-high {
  font-style: italic;
}

.title-text {
  font-size: 1.5rem;
  font-weight: 500;
}

.instructions-text {
  font-size: 1rem;
}

.question-description-text {
  font-size: 1.25rem;
  line-height: 1.5;
}

.question-description-desktop {
  font-size: 0.95rem;
  line-height: 1.4;
}

/* Desktop Layout */
.table-wrapper {
  display: none;
  overflow-x: auto;
}

.desktop-layout {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.question-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1.5rem;
  padding: 1rem;
  border: 1px solid rgba(0, 0, 0, 0.1);
  border-radius: 4px;
  background-color: rgba(var(--v-theme-primary), 0.02);
}

.question-info {
  display: flex;
  gap: 0.75rem;
}

.question-number {
  flex-shrink: 0;
  font-weight: 600;
  color: rgb(var(--v-theme-primary));
  min-width: 2rem;
  line-height: 1.5;
}

.question-text {
  flex: 1;
}

.question-label {
  font-weight: 500;
  margin-bottom: 0.25rem;
  line-height: 1.4;
}

.question-description {
  font-size: 0.875rem;
  margin-bottom: 0.25rem;
}

.question-controls {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  justify-content: flex-start;
}

.slider-wrapper {
  flex: 1;
}

.slider-value-display {
  text-align: center;
  font-size: 1.5rem;
  font-weight: 600;
  color: rgb(var(--v-theme-primary));
  margin-bottom: 0.5rem;
}

.desktop-slider {
  margin-bottom: 0.5rem;
}

.tick-labels-desktop {
  display: flex;
  justify-content: space-between;
  font-size: 0.75rem;
  color: rgba(0, 0, 0, 0.6);
  margin-top: 0.25rem;
  font-style: italic;
}

.na-checkbox {
  align-self: flex-start;
}

/* Carousel styles */
.efas-carousel {
  width: 100%;
  max-width: 800px;
  margin: 0 auto;
}

.question-carousel-card {
  border-radius: 12px;
  overflow: hidden;
}

span.bigger {
  font-size: larger;
}

@media (max-width: 767px) {
  .efas-carousel {
    height: calc(100dvh - 9rem);
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }

  .question-carousel-card {
    display: flex;
    flex-direction: column;
    height: 100%;
    overflow: hidden;
    min-height: 0;
  }

  .question-carousel-card :deep(.v-card-title),
  .question-carousel-card :deep(.v-card-actions) {
    flex-shrink: 0;
  }

  .question-carousel-card :deep(.v-card-text) {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
  }

  .question-carousel-card :deep(.v-card-actions) {
    margin-top: 0;
    z-index: 2;
    background: rgb(var(--v-theme-surface));
    border-top: 1px solid rgba(var(--v-border-color), 0.12);
  }

  .form-carousel {
    flex: 1 1 auto;
    min-height: 0;
    overflow: hidden;
  }
}

.question-dots {
  max-width: 100%;
  overflow-x: auto;
}

.cursor-pointer {
  cursor: pointer;
}

@media (max-width: 767px) {
  .efas-carousel {
    margin: 0;
    max-width: 100%;
  }

  .question-carousel-card {
    border-radius: 0;
  }

  .question-carousel-card :deep(.v-card-title),
  .question-carousel-card :deep(.v-card-text),
  .question-carousel-card :deep(.v-card-actions) {
    padding: 0;
  }
}

/* Responsive breakpoint */
@media (min-width: 768px) {
  .mobile-layout {
    display: none;
  }

  .table-wrapper {
    display: block;
  }
}

/* Print styles */
@media print {
  .mobile-layout {
    display: none;
  }

  .table-wrapper {
    display: block;
  }
}
</style>
