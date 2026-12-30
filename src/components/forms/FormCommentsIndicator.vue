<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDateFormat } from '@/composables/useDateFormat'
import type { FormAnswerComment } from '@/types/backend/scoring'

const props = defineProps<{
  comments: FormAnswerComment[]
}>()

const { t } = useI18n()
const { formatLocalizedCustomDate } = useDateFormat()
const dialogOpen = ref(false)

const previewComments = computed(() => props.comments.slice(0, 3))

const formatCommentDate = (dateValue: Date | string | null | undefined): string => {
  if (!dateValue) return t('common.notAvailable')
  return formatLocalizedCustomDate(String(dateValue), 'DD.MM.YYYY HH:mm')
}

const getQuestionText = (comment: FormAnswerComment): string => {
  return comment.questionKey || t('forms.comments.formLevel')
}
</script>

<template>
  <v-tooltip v-if="comments.length > 0" location="top">
    <template #activator="{ props: tooltipProps }">
      <v-chip
        v-bind="tooltipProps"
        color="warning"
        size="small"
        class="mb-2 ml-2"
        variant="tonal"
        prepend-icon="mdi-alert-circle-outline"
        @click="dialogOpen = true"
      >
        {{ comments.length }}
      </v-chip>
    </template>

    <div class="d-flex flex-column ga-1">
      <div v-for="(comment, index) in previewComments" :key="`${getQuestionText(comment)}-${comment.createdAt}-${index}`" class="d-flex align-center ga-2">
        <span class="font-weight-bold">{{ getQuestionText(comment) }}</span>
        <span class="text-caption text-medium-emphasis">{{ formatCommentDate(comment.createdAt) }}</span>
      </div>
    </div>
  </v-tooltip>

  <v-dialog v-model="dialogOpen" max-width="560" scrollable>
    <v-card>
      <v-card-title class="d-flex align-center justify-space-between">
        <span>{{ t('consultationOverview.comments') }}</span>
        <v-btn icon="mdi-close" variant="text" @click="dialogOpen = false" />
      </v-card-title>

      <v-card-text>
        <v-list lines="two" density="comfortable">
          <v-list-item
            v-for="(comment, index) in comments"
            :key="`${getQuestionText(comment)}-${comment.createdAt}-${index}`"
            class="px-0"
          >
            <template #title>
              <div class="d-flex align-center justify-space-between ga-2">
                <span class="font-weight-bold">{{ getQuestionText(comment) }}</span>
                <span class="text-caption text-medium-emphasis">{{ formatCommentDate(comment.createdAt) }}</span>
              </div>
            </template>

            <template #subtitle>
              <div class="mt-2 text-body-2 text-medium-emphasis">{{ comment.content }}</div>
            </template>
          </v-list-item>
        </v-list>
      </v-card-text>
    </v-card>
  </v-dialog>
</template>
