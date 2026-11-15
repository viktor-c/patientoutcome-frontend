<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDateFormat } from '@/composables/useDateFormat'
import type { ApiConsultationForm } from '@/types'
import type { FormAnswerComment } from '@/types/backend/scoring'
import ScoreScale from '@/components/ScoreScale.vue'
import { generateScaleInfo } from '@/utils/scaleInfo'
import { getAccessLevelColor } from '@/services/formVersionService'
import { isElsnerFeedbackTemplateId } from '@/views/Overview/elsnerFeedbackUtils'

const props = withDefaults(defineProps<{
  form: ApiConsultationForm
  compact?: boolean
  showComments?: boolean
  canArchive?: boolean
}>(), {
  compact: false,
  showComments: false,
  canArchive: false,
})

const emit = defineEmits<{
  'open-form': [formId: string]
  'open-feedback': [form: ApiConsultationForm]
  'archive-form': [{ formId: string; formTitle: string }]
}>()

const { t } = useI18n()
const { formatLocalizedCustomDate } = useDateFormat()

const safeFormatDate = (date: string | null | undefined, format: string = 'DD.MM.YYYY HH:mm'): string => {
  if (!date) return t('common.notAvailable')
  return formatLocalizedCustomDate(date, format)
}

const normalizeFormId = (id: unknown): string => (id == null ? '' : String(id))
const normalizedFormId = computed(() => normalizeFormId(props.form.id))

const getFormComments = (form: ApiConsultationForm): FormAnswerComment[] => {
  const comments = (form.patientFormData as Record<string, unknown> | null | undefined)?.comments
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
        createdAt: typeof candidate.createdAt === 'string'
          ? candidate.createdAt
          : new Date().toISOString(),
        createdByUserId: typeof candidate.createdByUserId === 'string' ? candidate.createdByUserId : null,
        createdByUsername: typeof candidate.createdByUsername === 'string' ? candidate.createdByUsername : null,
        source: candidate.source === 'staff' ? 'staff' : 'patient',
      } as FormAnswerComment
    })
    .filter((entry): entry is FormAnswerComment => entry !== null)
}

const comments = computed(() => getFormComments(props.form))
const commentCount = computed(() => comments.value.length)

const isElsnerFeedbackForm = computed(() => isElsnerFeedbackTemplateId(props.form.formTemplateId))

const getFormScore = (form: ApiConsultationForm): string => {
  if (form.patientFormData?.totalScore?.rawScore !== undefined && form.patientFormData?.totalScore?.rawScore !== null) {
    return form.patientFormData.totalScore.rawScore.toString()
  }
  return t('common.notAvailable')
}

const getFormStatusColor = (status: string | undefined): string => {
  if (!status) return 'grey'
  switch (status) {
    case 'completed':
    case 'complete':
      return 'success'
    case 'incomplete':
      return 'warning'
    case 'draft':
      return 'info'
    default:
      return 'grey'
  }
}

const getFormDisplayStatus = (form: ApiConsultationForm): string => {
  const reportedStatus = form.patientFormData?.fillStatus
  if (reportedStatus && reportedStatus !== 'draft') {
    return reportedStatus
  }

  if (!isElsnerFeedbackTemplateId(form.formTemplateId)) {
    return reportedStatus || 'draft'
  }

  const rawFormData = form.patientFormData?.rawFormData as Record<string, unknown> | undefined
  const elsnerFeedback = rawFormData?.elsnerFeedback as Record<string, unknown> | undefined
  const hasWeek = typeof elsnerFeedback?.currentWeek === 'number'
  const hasExpectation = typeof elsnerFeedback?.selectedExpectation === 'number'

  if (hasWeek && hasExpectation) {
    return 'complete'
  }

  return reportedStatus || 'draft'
}

const getFormAccessLevel = (form: ApiConsultationForm): string => {
  const formRecord = form as unknown as Record<string, unknown>
  return (formRecord.accessLevel || 'patient').toString()
}

const formatDuration = (seconds: number | undefined): string => {
  if (!seconds || seconds <= 0) return t('common.notAvailable')

  const minutes = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)

  return `${minutes}:${String(secs).padStart(2, '0')} min`
}

const calculateFormDuration = (form: ApiConsultationForm): string => {
  const formRecord = form as unknown as Record<string, unknown>
  const seconds = Number(formRecord.completionTimeSeconds || 0)
  if (seconds && seconds > 0) {
    return formatDuration(seconds)
  }

  const startTime = form.patientFormData?.beginFill || (formRecord.formStartTime as string | undefined)
  const endTime = form.patientFormData?.completedAt

  if (!startTime || !endTime) return t('common.notAvailable')

  const start = new Date(startTime).getTime()
  const end = new Date(endTime).getTime()
  const durationSeconds = Math.floor((end - start) / 1000)

  if (durationSeconds <= 0) return t('common.notAvailable')

  const minutes = Math.floor(durationSeconds / 60)
  const secs = Math.floor(durationSeconds % 60)
  return `${minutes}:${String(secs).padStart(2, '0')} min`
}

const getFormStartTime = (form: ApiConsultationForm): string | null => {
  if (form.patientFormData?.beginFill) return form.patientFormData.beginFill
  const formRecord = form as unknown as Record<string, unknown>
  const startTime = formRecord.formStartTime
  return typeof startTime === 'string' ? startTime : null
}

const hasFormCompletionInfo = (form: ApiConsultationForm): boolean => {
  if (form.patientFormData?.completedAt) return true
  const formRecord = form as unknown as Record<string, unknown>
  const completionTimeSeconds = formRecord.completionTimeSeconds
  return typeof completionTimeSeconds === 'number'
}

const openForm = () => {
  if (!normalizedFormId.value) return
  emit('open-form', normalizedFormId.value)
}

const openFeedback = () => emit('open-feedback', props.form)
const archiveForm = () => {
  if (!normalizedFormId.value) return
  emit('archive-form', {
    formId: normalizedFormId.value,
    formTitle: props.form.title || t('forms.consultation.untitledForm'),
  })
}
</script>

<template>
  <v-card variant="outlined" :class="compact ? undefined : 'h-100'" :size="compact ? 'small' : undefined">
    <v-card-text v-if="compact" class="py-2">
      <div class="d-flex align-center justify-space-between">
        <div class="flex-grow-1 me-3">
          <p class="text-body-2 font-weight-medium mb-1">
            {{ form.title || t('forms.consultation.untitledForm') }}
          </p>
          <div class="d-flex align-center gap-2 mb-2">
            <v-chip :color="getFormStatusColor(getFormDisplayStatus(form))" size="x-small">
              {{ getFormDisplayStatus(form) }}
            </v-chip>
            <v-chip :color="getAccessLevelColor(getFormAccessLevel(form))" size="x-small" variant="tonal">
              {{ getFormAccessLevel(form) }}
            </v-chip>
            <span class="text-caption">
              <template v-if="isElsnerFeedbackForm">
                <v-btn variant="text" size="x-small" class="px-1" @click.stop="openFeedback">
                  {{ t('consultationOverview.openFeedbackChart') }}
                </v-btn>
              </template>
              <template v-else>
                {{ t('consultationOverview.score') }}: {{ getFormScore(form) }}
              </template>
            </span>
          </div>
          <div v-if="!isElsnerFeedbackForm && form.patientFormData?.totalScore && form.formTemplateId" class="mt-2">
            <ScoreScale :scale-info="generateScaleInfo(form.patientFormData.totalScore, form.formTemplateId)" :height="6" />
          </div>
        </div>
        <v-btn color="primary" variant="text" size="small" @click="openForm">
          {{ t('consultationOverview.review') }}
        </v-btn>
      </div>
    </v-card-text>

    <template v-else>
      <v-card-title class="text-subtitle-1">
        {{ form.title || t('forms.consultation.untitledForm') }}
        <v-chip :color="getFormStatusColor(getFormDisplayStatus(form))" size="small" class="mb-2">
          {{ getFormDisplayStatus(form) }}
        </v-chip>
        <v-chip :color="getAccessLevelColor(getFormAccessLevel(form))" size="small" class="mb-2 ml-2" variant="tonal">
          {{ getFormAccessLevel(form) }}
        </v-chip>
        <v-menu v-if="showComments && commentCount > 0" open-on-hover location="bottom">
          <template #activator="{ props: menuProps }">
            <v-chip
              v-bind="menuProps"
              color="warning"
              size="small"
              class="mb-2 ml-2"
              variant="tonal"
              prepend-icon="mdi-comment-text-multiple-outline">
              {{ commentCount }}
            </v-chip>
          </template>
          <v-card min-width="420" max-width="680">
            <v-card-title class="text-subtitle-2">{{ t('consultationOverview.comments') }}</v-card-title>
            <v-card-text class="py-2">
              <v-list density="compact" class="py-0">
                <v-list-item
                  v-for="(comment, commentIndex) in comments"
                  :key="`${normalizedFormId}-comment-${commentIndex}`"
                  class="px-0">
                  <div class="text-caption text-medium-emphasis mb-1">
                    {{ t('consultationOverview.commentTimestamp') }}:
                    {{ safeFormatDate(String(comment.createdAt), 'DD.MM.YYYY HH:mm') }}
                  </div>
                  <div class="text-caption mb-1">
                    <strong>{{ t('consultationOverview.commentQuestion') }}:</strong>
                    {{ comment.questionLabel || comment.questionKey || t('forms.comments.formLevel') }}
                  </div>
                  <div class="text-body-2">
                    <strong>{{ t('consultationOverview.commentText') }}:</strong> {{ comment.content }}
                  </div>
                </v-list-item>
              </v-list>
            </v-card-text>
          </v-card>
        </v-menu>
      </v-card-title>
      <v-card-text>
        <p class="text-body-2 mb-2">
          <template v-if="isElsnerFeedbackForm">
            <strong>{{ t('consultationOverview.feedbackTrend') }}:</strong>
            <v-btn variant="text" size="small" class="px-1" @click="openFeedback">
              {{ t('consultationOverview.openFeedbackChart') }}
            </v-btn>
          </template>
          <template v-else>
            <strong>{{ t('consultationOverview.score') }}:</strong> {{ getFormScore(form) }}
          </template>
        </p>
        <div v-if="!isElsnerFeedbackForm && form.patientFormData?.totalScore && form.formTemplateId" class="mb-3">
          <ScoreScale :scale-info="generateScaleInfo(form.patientFormData.totalScore, form.formTemplateId)" />
        </div>
        <p class="text-body-2 mb-2" v-if="getFormStartTime(form)">
          <strong>{{ t('consultationOverview.formStartTime') }}:</strong>
          {{ safeFormatDate(getFormStartTime(form), 'DD.MM.YYYY HH:mm:ss') }}
        </p>
        <p class="text-body-2 mb-2" v-if="getFormStartTime(form) && hasFormCompletionInfo(form)">
          <strong>{{ t('consultationOverview.formDuration') }}:</strong>
          {{ calculateFormDuration(form) }}
        </p>
        <p class="text-body-2 mb-2" v-if="form.patientFormData?.completedAt">
          <strong>{{ t('consultationOverview.completedAt') }}:</strong>
          {{ safeFormatDate(form.patientFormData?.completedAt, 'DD.MM.YYYY HH:mm:ss') }}
        </p>
        <p class="text-body-2 mb-2" v-if="form.updatedAt">
          <strong>{{ t('consultationOverview.lastUpdated') }}:</strong>
          {{ safeFormatDate(form.updatedAt, 'DD.MM.YYYY HH:mm:ss') }}
        </p>
      </v-card-text>
      <v-card-actions>
        <v-btn color="primary" variant="text" @click="openForm">
          {{ t('consultationOverview.reviewForm') }}
        </v-btn>
        <v-spacer></v-spacer>
        <v-tooltip v-if="canArchive" location="top">
          <template #activator="{ props: tooltipProps }">
            <v-btn
              v-bind="tooltipProps"
              color="warning"
              variant="text"
              icon="mdi-archive"
              @click="archiveForm"
              :disabled="!normalizedFormId">
            </v-btn>
          </template>
          <span>{{ t('consultationOverview.archiveFormTooltip') }}</span>
        </v-tooltip>
      </v-card-actions>
    </template>
  </v-card>
</template>
