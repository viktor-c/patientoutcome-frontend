<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDateFormat } from '@/composables/useDateFormat'
import { useUserStore } from '@/stores'
import type { ApiConsultationForm } from '@/types'
import type { FormAnswerComment } from '@/types/backend/scoring'
import ElsnerFeedbackChart, { type ElsnerPoint } from '@/components/forms/ElsnerFeedbackChart.vue'
import ScoreScale from '@/components/ScoreScale.vue'
import { generateScaleInfo } from '@/utils/scaleInfo'
import { getAccessLevelColor } from '@/services/formVersionService'
import { isElsnerFeedbackTemplateId, parseElsnerFeedbackPoints } from '@/views/Overview/elsnerFeedbackUtils'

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
  'archive-form': [{ formId: string; formTitle: string }]
}>()

const { t } = useI18n()
const { formatLocalizedCustomDate } = useDateFormat()
const userStore = useUserStore()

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
const elsnerFeedbackDialog = ref(false)
const elsnerFeedbackDialogTitle = ref('')
const elsnerFeedbackDialogPoints = ref<ElsnerPoint[]>([])
const showElsnerTrendLine = computed(() => userStore.isAuthenticated() && !userStore.isKioskUser())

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
  const patientFormData = (formRecord.patientFormData as Record<string, unknown> | null | undefined)
  const tracking = (patientFormData?.formFillTimeData ?? patientFormData?.timeTracking) as Record<string, unknown> | null | undefined
  const trackedActiveMs = typeof tracking?.activeDurationMs === 'number' ? tracking.activeDurationMs : (typeof (tracking?.form as Record<string, unknown> | undefined)?.activeDurationMs === 'number' ? (tracking?.form as Record<string, unknown>).activeDurationMs as number : 0)

  if (trackedActiveMs > 0) {
    return formatDuration(Math.round(trackedActiveMs / 1000))
  }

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

const showTimingDetails = ref(false)

type QuestionTimingRow = {
  number: number
  question: string
  openedAtRaw: string | null
  answeredAtRaw: string | null
  savedAtRaw: string | null
  openedTime: string
  timeToAnswerSeconds: number | null
  timeToNextSeconds: number | null
  answerDeviationSeconds: number | null
  nextDeviationSeconds: number | null
}

const getDetailedTimingEntries = (form: ApiConsultationForm): Array<{ label: string; value: string }> => {
  const formRecord = form as unknown as Record<string, unknown>
  const patientFormData = (formRecord.patientFormData as Record<string, unknown> | null | undefined)
  const tracking = (patientFormData?.formFillTimeData ?? patientFormData?.timeTracking) as Record<string, unknown> | null | undefined
  const entries: Array<{ label: string; value: string }> = []

  const addEntry = (label: string, value: unknown) => {
    if (value == null || value === '') return

    if (typeof value === 'number') {
      entries.push({ label, value: formatDuration(Math.max(0, Math.round(value / 1000))) })
      return
    }

    if (typeof value === 'string' || value instanceof Date) {
      entries.push({ label, value: safeFormatDate(String(value), 'DD.MM.YYYY HH:mm:ss') })
      return
    }
  }

  if (tracking) {
    addEntry('Introduction opened', (tracking.introduction as Record<string, unknown> | undefined)?.openedAt)
    addEntry('Introduction answered', (tracking.introduction as Record<string, unknown> | undefined)?.answeredAt)
    addEntry('Introduction saved', (tracking.introduction as Record<string, unknown> | undefined)?.savedAt)

    const questionEntries = Object.entries(((tracking.questions as Record<string, unknown>) ?? {}))
    questionEntries.forEach(([questionKey, questionValue]) => {
      const questionTiming = (questionValue as Record<string, unknown> | undefined) ?? {}
      addEntry(`Question ${questionKey} opened`, questionTiming.openedAt)
      addEntry(`Question ${questionKey} answered`, questionTiming.answeredAt)
      addEntry(`Question ${questionKey} saved`, questionTiming.savedAt)
    })

    addEntry('Form saved', (tracking.form as Record<string, unknown> | undefined)?.savedAt)
    addEntry('Total active duration', tracking.activeDurationMs ?? (tracking.form as Record<string, unknown> | undefined)?.activeDurationMs)
  }

  if (entries.length === 0) {
    const startTime = getFormStartTime(form)
    const endTime = form.patientFormData?.completedAt
    if (startTime && endTime) {
      entries.push({ label: 'Form started', value: safeFormatDate(startTime, 'DD.MM.YYYY HH:mm:ss') })
      entries.push({ label: 'Form completed', value: safeFormatDate(endTime, 'DD.MM.YYYY HH:mm:ss') })
    }
  }

  return entries
}

const getQuestionTimingRows = (form: ApiConsultationForm): QuestionTimingRow[] => {
  const formRecord = form as unknown as Record<string, unknown>
  const patientFormData = (formRecord.patientFormData as Record<string, unknown> | null | undefined)
  const tracking = (patientFormData?.formFillTimeData ?? patientFormData?.timeTracking) as Record<string, unknown> | null | undefined
  const questions = ((tracking?.questions as Record<string, unknown>) ?? {})

  const rows: QuestionTimingRow[] = Object.entries(questions).map(([questionKey, rawValue], index) => {
    const questionTiming = (rawValue as Record<string, unknown>) ?? {}
    const openedAt = questionTiming.openedAt ? String(questionTiming.openedAt) : null
    const answeredAt = questionTiming.answeredAt ? String(questionTiming.answeredAt) : null
    const savedAt = questionTiming.savedAt ? String(questionTiming.savedAt) : null

    const openedMs = openedAt ? new Date(openedAt).getTime() : NaN
    const answeredMs = answeredAt ? new Date(answeredAt).getTime() : NaN
    const savedMs = savedAt ? new Date(savedAt).getTime() : NaN
    const timeToAnswerSeconds = Number.isFinite(openedMs) && Number.isFinite(answeredMs) && answeredMs >= openedMs
      ? (answeredMs - openedMs) / 1000
      : null
    const timeToNextSeconds = Number.isFinite(openedMs) && Number.isFinite(savedMs) && savedMs >= openedMs
      ? (savedMs - openedMs) / 1000
      : null

    return {
      number: index + 1,
      question: questionKey,
      openedAtRaw: openedAt,
      answeredAtRaw: answeredAt,
      savedAtRaw: savedAt,
      openedTime: openedAt ? safeFormatDate(openedAt, 'HH:mm:ss') : t('common.notAvailable'),
      timeToAnswerSeconds,
      timeToNextSeconds,
      answerDeviationSeconds: null,
      nextDeviationSeconds: null,
    }
  })

  const answerValues = rows
    .map((row) => row.timeToAnswerSeconds)
    .filter((value): value is number => typeof value === 'number' && Number.isFinite(value))
  const nextValues = rows
    .map((row) => row.timeToNextSeconds)
    .filter((value): value is number => typeof value === 'number' && Number.isFinite(value))

  const answerMean = answerValues.length > 0
    ? (answerValues.reduce((sum, value) => sum + value, 0) / answerValues.length)
    : null
  const nextMean = nextValues.length > 0
    ? (nextValues.reduce((sum, value) => sum + value, 0) / nextValues.length)
    : null

  return rows.map((row) => ({
    ...row,
    answerDeviationSeconds: row.timeToAnswerSeconds == null || answerMean == null ? null : row.timeToAnswerSeconds - answerMean,
    nextDeviationSeconds: row.timeToNextSeconds == null || nextMean == null ? null : row.timeToNextSeconds - nextMean,
  }))
}

const questionTimingRows = computed(() => getQuestionTimingRows(props.form))

const meanAnswerSeconds = computed(() => {
  const values = questionTimingRows.value
    .map((row) => row.timeToAnswerSeconds)
    .filter((value): value is number => typeof value === 'number' && Number.isFinite(value))

  if (values.length === 0) return null
  return values.reduce((sum, value) => sum + value, 0) / values.length
})

const meanNextSeconds = computed(() => {
  const values = questionTimingRows.value
    .map((row) => row.timeToNextSeconds)
    .filter((value): value is number => typeof value === 'number' && Number.isFinite(value))

  if (values.length === 0) return null
  return values.reduce((sum, value) => sum + value, 0) / values.length
})

const answerStdDevSeconds = computed(() => {
  const mean = meanAnswerSeconds.value
  if (mean == null) return null

  const values = questionTimingRows.value
    .map((row) => row.timeToAnswerSeconds)
    .filter((value): value is number => typeof value === 'number' && Number.isFinite(value))

  if (values.length === 0) return null

  const variance = values.reduce((sum, value) => sum + ((value - mean) ** 2), 0) / values.length
  return Math.sqrt(variance)
})

const nextStdDevSeconds = computed(() => {
  const mean = meanNextSeconds.value
  if (mean == null) return null

  const values = questionTimingRows.value
    .map((row) => row.timeToNextSeconds)
    .filter((value): value is number => typeof value === 'number' && Number.isFinite(value))

  if (values.length === 0) return null

  const variance = values.reduce((sum, value) => sum + ((value - mean) ** 2), 0) / values.length
  return Math.sqrt(variance)
})

const formatSeconds = (value: number | null | undefined): string => {
  if (value == null || !Number.isFinite(value)) return t('common.notAvailable')
  return value.toFixed(2)
}

const getTimeDiffTooltip = (
  fromTimestamp: string | null,
  toTimestamp: string | null,
  diffSeconds: number | null,
): string => {
  if (!fromTimestamp || !toTimestamp || diffSeconds == null) return t('common.notAvailable')
  return `${safeFormatDate(fromTimestamp, 'HH:mm:ss')} -> ${safeFormatDate(toTimestamp, 'HH:mm:ss')} = ${formatSeconds(diffSeconds)} s`
}

const getStdDevTooltip = (
  meanSeconds: number | null,
  stdDevSeconds: number | null,
): string => {
  return `Mean: ${formatSeconds(meanSeconds)} s | SD: ${formatSeconds(stdDevSeconds)} s`
}

const getStdDeviationDistance = (deviation: number | null, stdDev: number | null): number | null => {
  if (deviation == null) return null
  if (stdDev == null || stdDev === 0) return 0
  return Math.abs(deviation) / stdDev
}

const formatStdDeviationDistance = (deviation: number | null, stdDev: number | null): string => {
  const distance = getStdDeviationDistance(deviation, stdDev)
  if (distance == null || !Number.isFinite(distance)) return t('common.notAvailable')
  return `${distance.toFixed(2)}σ`
}

const getDeviationColor = (deviation: number | null, stdDev: number | null): 'success' | 'warning' | 'error' | 'grey' => {
  if (deviation == null) return 'grey'
  const absZScore = getStdDeviationDistance(deviation, stdDev)
  if (absZScore == null) return 'grey'
  if (absZScore <= 1) return 'success'
  if (absZScore <= 2) return 'warning'
  return 'error'
}

const timingTableHeaders = [
  { title: '', key: 'number', sortable: true, align: 'start' as const, width: '56px' },
  { title: 'question', key: 'question', sortable: true, align: 'start' as const },
  { title: 'opened', key: 'openedAtRaw', sortable: true, align: 'start' as const },
  { title: 'time to answer', key: 'timeToAnswerSeconds', sortable: true, align: 'start' as const },
  { title: 'std dev', key: 'answerDeviationSeconds', sortable: true, align: 'start' as const },
  { title: 'time to next', key: 'timeToNextSeconds', sortable: true, align: 'start' as const },
  { title: 'std dev', key: 'nextDeviationSeconds', sortable: true, align: 'start' as const },
]

const getFormFillDate = (form: ApiConsultationForm): string => {
  const formRecord = form as unknown as Record<string, unknown>
  const completedAt = form.patientFormData?.completedAt
    ?? (typeof formRecord.formEndTime === 'string' ? formRecord.formEndTime : null)
    ?? getFormStartTime(form)
  if (!completedAt) return t('common.notAvailable')
  return safeFormatDate(completedAt, 'DD.MM.YYYY')
}

const fallbackTimingEntries = computed(() => getDetailedTimingEntries(props.form))

const openForm = () => {
  if (!normalizedFormId.value) return
  emit('open-form', normalizedFormId.value)
}

const getElsnerFeedbackPoints = (form: ApiConsultationForm): ElsnerPoint[] => {
  return parseElsnerFeedbackPoints(form.patientFormData?.rawFormData)
}

const openFeedback = () => {
  elsnerFeedbackDialogPoints.value = getElsnerFeedbackPoints(props.form)
  elsnerFeedbackDialogTitle.value = props.form.title || t('forms.consultation.untitledForm')
  elsnerFeedbackDialog.value = true
}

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
          <p class="text-body-medium font-weight-medium mb-1">
            {{ form.title || t('forms.consultation.untitledForm') }}
          </p>
          <div class="d-flex align-center gap-2 mb-2">
            <v-chip :color="getFormStatusColor(getFormDisplayStatus(form))" size="x-small">
              {{ getFormDisplayStatus(form) }}
            </v-chip>
            <v-chip :color="getAccessLevelColor(getFormAccessLevel(form))" size="x-small" variant="tonal">
              {{ getFormAccessLevel(form) }}
            </v-chip>
            <span class="text-body-small">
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
            <ScoreScale :scale-info="generateScaleInfo(form.patientFormData.totalScore, form.formTemplateId)"
                        :height="6" />
          </div>
        </div>
        <v-btn color="primary" variant="text" size="small" @click="openForm">
          {{ t('consultationOverview.review') }}
        </v-btn>
      </div>
    </v-card-text>

    <template v-else>
      <v-card-title class="text-body-large">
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
            <v-card-title class="text-title-small">{{ t('consultationOverview.comments') }}</v-card-title>
            <v-card-text class="py-2">
              <v-list density="compact" class="py-0">
                <v-list-item
                             v-for="(comment, commentIndex) in comments"
                             :key="`${normalizedFormId}-comment-${commentIndex}`"
                             class="px-0">
                  <div class="text-body-small text-medium-emphasis mb-1">
                    {{ t('consultationOverview.commentTimestamp') }}:
                    {{ safeFormatDate(String(comment.createdAt), 'DD.MM.YYYY HH:mm') }}
                  </div>
                  <div class="text-body-small mb-1">
                    <strong>{{ t('consultationOverview.commentQuestion') }}:</strong>
                    {{ comment.questionLabel || comment.questionKey || t('forms.comments.formLevel') }}
                  </div>
                  <div class="text-body-medium">
                    <strong>{{ t('consultationOverview.commentText') }}:</strong> {{ comment.content }}
                  </div>
                </v-list-item>
              </v-list>
            </v-card-text>
          </v-card>
        </v-menu>
      </v-card-title>
      <v-card-text>
        <p class="text-body-medium mb-2">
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
        <p class="text-body-medium mb-2" v-if="getFormStartTime(form)">
          <strong>{{ t('consultationOverview.formStartTime') }}:</strong>
          {{ safeFormatDate(getFormStartTime(form), 'DD.MM.YYYY HH:mm:ss') }}
        </p>
        <p class="text-body-medium mb-2" v-if="getFormStartTime(form) && hasFormCompletionInfo(form)">
          <strong>{{ t('consultationOverview.formDuration') }}:</strong>
          <v-dialog v-model="showTimingDetails" max-width="1200">
            <template #activator="{ props: dialogProps }">
              <v-btn v-bind="dialogProps" variant="text" density="comfortable" class="px-1 py-0 text-body-medium"
                     @click.stop>
                {{ calculateFormDuration(form) }}
              </v-btn>
            </template>
            <v-card>
              <v-card-title class="text-body-large">Form timing — {{ getFormFillDate(form) }}</v-card-title>
              <v-card-text>
                <template v-if="questionTimingRows.length > 0">
                  <div class="text-body-small mb-3">
                    Time to answer mean: {{ formatSeconds(meanAnswerSeconds) }} s (SD {{
                      formatSeconds(answerStdDevSeconds) }} s) |
                    Time to next mean: {{ formatSeconds(meanNextSeconds) }} s (SD {{ formatSeconds(nextStdDevSeconds) }}
                    s)
                  </div>
                  <v-data-table
                                :headers="timingTableHeaders"
                                :items="questionTimingRows"
                                :items-per-page="-1"
                                hide-default-footer
                                fixed-header
                                height="460"
                                class="elevation-0 timing-table">
                    <template #item.number="{ item }">
                      <div class="timing-number-cell">{{ item.number }}</div>
                    </template>
                    <template #item.openedAtRaw="{ item }">
                      {{ item.openedTime }}
                    </template>
                    <template #item.timeToAnswerSeconds="{ item }">
                      <v-tooltip location="top">
                        <template #activator="{ props: tooltipProps }">
                          <span v-bind="tooltipProps">
                            {{ formatSeconds(item.timeToAnswerSeconds) }}
                          </span>
                        </template>
                        <span>{{ getTimeDiffTooltip(item.openedAtRaw, item.answeredAtRaw, item.timeToAnswerSeconds)
                        }}</span>
                      </v-tooltip>
                    </template>
                    <template #item.answerDeviationSeconds="{ item }">
                      <v-tooltip location="top">
                        <template #activator="{ props: tooltipProps }">
                          <v-chip v-bind="tooltipProps"
                                  :color="getDeviationColor(item.answerDeviationSeconds, answerStdDevSeconds)"
                                  size="small" variant="tonal">
                            {{ formatStdDeviationDistance(item.answerDeviationSeconds, answerStdDevSeconds) }}
                          </v-chip>
                        </template>
                        <span>{{ getStdDevTooltip(meanAnswerSeconds, answerStdDevSeconds) }}</span>
                      </v-tooltip>
                    </template>
                    <template #item.timeToNextSeconds="{ item }">
                      <v-tooltip location="top">
                        <template #activator="{ props: tooltipProps }">
                          <span v-bind="tooltipProps">
                            {{ formatSeconds(item.timeToNextSeconds) }}
                          </span>
                        </template>
                        <span>{{ getTimeDiffTooltip(item.openedAtRaw, item.savedAtRaw, item.timeToNextSeconds) }}</span>
                      </v-tooltip>
                    </template>
                    <template #item.nextDeviationSeconds="{ item }">
                      <v-tooltip location="top">
                        <template #activator="{ props: tooltipProps }">
                          <v-chip v-bind="tooltipProps"
                                  :color="getDeviationColor(item.nextDeviationSeconds, nextStdDevSeconds)" size="small"
                                  variant="tonal">
                            {{ formatStdDeviationDistance(item.nextDeviationSeconds, nextStdDevSeconds) }}
                          </v-chip>
                        </template>
                        <span>{{ getStdDevTooltip(meanNextSeconds, nextStdDevSeconds) }}</span>
                      </v-tooltip>
                    </template>
                  </v-data-table>
                </template>
                <v-list v-else density="compact" class="py-0">
                  <v-list-item v-for="(entry, index) in fallbackTimingEntries"
                               :key="`${normalizedFormId}-timing-${index}`"
                               class="px-0">
                    <div class="text-body-small text-medium-emphasis d-block">{{ entry.label }}</div>
                    <div>{{ entry.value }}</div>
                  </v-list-item>
                </v-list>
              </v-card-text>
            </v-card>
          </v-dialog>
        </p>
        <p class="text-body-medium mb-2" v-if="form.patientFormData?.completedAt">
          <strong>{{ t('consultationOverview.completedAt') }}:</strong>
          {{ safeFormatDate(form.patientFormData?.completedAt, 'DD.MM.YYYY HH:mm:ss') }}
        </p>
        <p class="text-body-medium mb-2" v-if="form.updatedAt">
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

    <v-dialog v-model="elsnerFeedbackDialog" max-width="900">
      <v-card>
        <v-card-title>{{ elsnerFeedbackDialogTitle }}</v-card-title>
        <v-card-text>
          <ElsnerFeedbackChart
            :points="elsnerFeedbackDialogPoints"
            :show-trend-line="showElsnerTrendLine"
            :interactive="false"
            :x-axis-label="t('consultationOverview.feedbackXAxis')"
            :y-axis-label="t('consultationOverview.feedbackYAxis')" />
        </v-card-text>
        <v-card-actions>
          <v-spacer></v-spacer>
          <v-btn variant="text" @click="elsnerFeedbackDialog = false">{{ t('common.close') }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-card>
</template>
