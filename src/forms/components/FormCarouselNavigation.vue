<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

interface Props {
  isFirstQuestion: boolean
  isLastQuestion: boolean
  isCurrentQuestionAnswered: boolean
  readonly: boolean
  totalQuestions: number
  allQuestionsAnswered?: boolean
  isReviewMode?: boolean
  hasCurrentQuestionComment?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  allQuestionsAnswered: false,
  isReviewMode: false,
  hasCurrentQuestionComment: false,
})

const emit = defineEmits<{
  previous: []
  next: []
  comment: []
  submit: []
  cancel: []
  saveAndGoToPreviousForm: []
  saveAndGoToNextForm: []
}>()

const { t } = useI18n()
const isSingleQuestion = computed(() => props.totalQuestions === 1)
const canAdvanceToNextQuestion = computed(() => props.isCurrentQuestionAnswered || props.readonly)
const showUnansweredNextDialog = ref(false)
const hasExistingQuestionComment = computed(() => props.hasCurrentQuestionComment)

const handleNextClick = () => {
  if (props.isReviewMode || canAdvanceToNextQuestion.value) {
    emit('next')
    return
  }

  showUnansweredNextDialog.value = true
}

const handleCommentPrompt = () => {
  showUnansweredNextDialog.value = false
  emit('comment')
}
</script>

<template>
  <v-card-actions class="flex-column align-center ga-2 w-100">
    <div class="d-flex justify-center flex-wrap ga-2 w-100">
      <template v-if="!isSingleQuestion && !allQuestionsAnswered">
        <v-btn
               :disabled="isFirstQuestion"
               variant="outlined"
               color="primary"
               size="small"
               prepend-icon="mdi-chevron-left"
               @click="emit('previous')">
          {{ t('buttons.previous') }}
        </v-btn>

        <v-btn
               variant="tonal"
               color="warning"
               size="small"
               prepend-icon="mdi-comment-alert-outline"
               :disabled="readonly"
               @click="emit('comment')">
          {{ t('forms.comments.add') }}
          <v-tooltip activator="parent" location="top">{{ t('forms.comments.hint') }}</v-tooltip>
        </v-btn>

        <v-btn
               :variant="canAdvanceToNextQuestion ? 'elevated' : 'flat'"
               :color="canAdvanceToNextQuestion ? 'primary' : 'grey'"
               :class="{ 'opacity-60': !canAdvanceToNextQuestion }"
               size="small"
               append-icon="mdi-chevron-right"
               @click="handleNextClick">
          {{ t('buttons.next') }}
        </v-btn>
      </template>
    </div>

    <div v-if="allQuestionsAnswered && !isReviewMode" class="w-100 d-flex justify-center flex-wrap ga-2 mt-2">
      <v-btn
             variant="elevated"
             color="success"
             size="small"
             @click="emit('submit')">
        {{ t('flow.finishAndClose') }}
      </v-btn>
    </div>

    <div v-else-if="allQuestionsAnswered" class="w-100 d-flex justify-center flex-wrap ga-2 mt-2">
      <v-btn
             variant="elevated"
             color="success"
             size="small"
             @click="emit('saveAndGoToPreviousForm')">
        {{ t('buttons.goToPreviousForm') }}
      </v-btn>
      <v-btn
             variant="elevated"
             color="success"
             size="small"
             @click="emit('saveAndGoToNextForm')">
        {{ t('buttons.goToNextForm') }}
      </v-btn>
    </div>
  </v-card-actions>

  <v-dialog v-model="showUnansweredNextDialog" max-width="420">
    <v-card>
      <v-card-title>
        {{ hasExistingQuestionComment ? t('forms.comments.answerBetterThanNoAnswerTitle') :
          t('forms.comments.unansweredTitle') }}
      </v-card-title>
      <v-card-text>
        <p>
          {{ hasExistingQuestionComment ? t('forms.comments.answerBetterThanNoAnswer') :
            t('forms.comments.unansweredPrompt') }}
        </p>
        <p v-if="!hasExistingQuestionComment" class="text-body-medium mt-3 mb-0 text-medium-emphasis">
          {{ t('forms.comments.unansweredHelper') }}
        </p>
      </v-card-text>
      <v-card-actions class="justify-end">
        <v-btn v-if="!hasExistingQuestionComment" variant="text" @click="showUnansweredNextDialog = false">
          {{ t('forms.comments.selectAnswer') }}
        </v-btn>
        <v-btn v-if="hasExistingQuestionComment" variant="text" @click="showUnansweredNextDialog = false">
          {{ t('forms.comments.tryToAnswer') }}
        </v-btn>
        <v-btn v-if="!hasExistingQuestionComment" color="primary" @click="handleCommentPrompt">
          {{ t('forms.comments.leaveComment') }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.opacity-60 {
  opacity: 0.6;
}
</style>
