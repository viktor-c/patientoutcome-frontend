<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { ResponseError, type Consultation } from '@/api'
import { useI18n } from 'vue-i18n'
import { useDateFormat } from '@/composables/useDateFormat'
import DashboardSearchDialog from '@/components/dialogs/DashboardSearchDialog.vue'
import type { ApiConsultation } from '@/types'
import {
  getPatientExternalIds,
  getPatientCaseExternalIds,
  getAccessInfo,
  getCompletionStyle,
  getFormId,
  getFormTitle,
  getCaseIdFromPatientCase,
} from '@/utils/dashboardUtils'

import { consultationApi } from '@/api'
import { patientCaseApi } from '@/api'
import { useUserStore } from '@/stores/userStore'
import { useDashboardStore } from '@/stores/dashboardStore'
const userStore = useUserStore()
const dashboardStore = useDashboardStore()

const formCompletionFilter = ref<'all' | 'incomplete' | 'complete'>('all')

// Initialize selectedDate from store if available, otherwise use default range
const getDefaultDateRange = (): [number, number] => [
  new Date().setDate(new Date().getDate() - Number(userStore.daysBeforeConsultations || 7)),
  new Date().setDate(new Date().getDate() + 7)
]

const storedDateRange = dashboardStore.getDateRange()
const selectedDate = ref<[number, number] | null>(
  storedDateRange && storedDateRange[0] !== null && storedDateRange[1] !== null
    ? (storedDateRange as [number, number])
    : getDefaultDateRange()
)

const { t } = useI18n()
const router = useRouter()
const route = useRoute()
const { formatLocalizedCustomDate } = useDateFormat()

// Watch for changes to selectedDate and persist to store
watch(() => selectedDate.value, (newValue) => {
  if (newValue && Array.isArray(newValue) && newValue.length === 2) {
    dashboardStore.setDateRange(newValue as [number, number])
  }
}, { deep: true })

watch(() => route.query?.refresh, (newVal) => {
  if (newVal) {
    fetchConsultations()
  }
})

// Helper function to safely format dates
const safeFormatDate = (date: string | null | undefined, format: string = 'DD.MM.YYYY'): string => {
  if (!date) return 'N/A'
  return formatLocalizedCustomDate(date, format)
}

const consultations = ref<ApiConsultation[]>([])

// Full headers for desktop, reduced set for small screens
const desktopHeaders = [
  { title: t('dashboard.date'), value: 'dateAndTime', sortable: true },
  { title: t('forms.patient.externalId'), value: 'patientExternalIds', align: 'start' as const, sortable: true },
  { title: t('dashboard.mainDiagnosis'), value: 'patientCaseId.mainDiagnosis', sortable: true },
  { title: t('dashboard.patientCase'), value: 'patientCaseId' },
  { title: 'Access Code / Kiosk', value: 'accessInfo', align: 'center' as const, sortable: false },
  { title: t('dashboard.forms'), value: 'forms', align: 'end' as const, sortable: false, key: 'data-table-expand' },
  { title: t('dashboard.actions'), key: 'actions', align: 'end' as const, sortable: false },
]

const formCompletionFilterIcons = {
  all: 'mdi-filter-variant',
  incomplete: 'mdi-filter-variant-minus',
  complete: 'mdi-filter-variant-check',
}

const formCompletionFilterTooltips = {
  all: 'Show all consultations',
  incomplete: 'Show only consultations with incomplete forms',
  complete: 'Show only consultations with complete forms',
}

const mobileHeaders = [
  { title: t('forms.patient.externalId'), value: 'patientExternalIds', align: 'start' as const },
  { title: t('dashboard.date'), value: 'dateAndTime' },
  { title: 'Access Code / Kiosk', value: 'accessInfo', align: 'center' as const },
  { title: t('dashboard.actions'), key: 'actions', align: 'end' as const },
]

// reactive headers switch based on window width
const headers = ref(window.innerWidth < 700 ? mobileHeaders : desktopHeaders)

// Listen for resize to toggle header set
if (typeof window !== 'undefined') {
  window.addEventListener('resize', () => {
    headers.value = window.innerWidth < 700 ? mobileHeaders : desktopHeaders
  })
}

const openConsultation = (id: string | null | undefined) => {
  if (id) {
    router.push({ name: 'consultationoverview', params: { consultationId: id } })
  }
}

const cycleFormCompletionFilter = () => {
  const states: ('all' | 'incomplete' | 'complete')[] = ['all', 'incomplete', 'complete']
  const currentIndex = states.indexOf(formCompletionFilter.value)
  formCompletionFilter.value = states[(currentIndex + 1) % states.length]
}

// Navigate to creation flow to start a new patient/case/consultation
const startCreationFlow = () => {
  router.push({ name: 'creation-flow' })
}

// Called when a table row is clicked. We keep this separate so we can stop
// propagation on individual action controls (icons/buttons) and still allow
// clicking the row to open the consultation.
const onRowClick = (_evt: Event, item: unknown) => {
  openConsultation((item as { item: Consultation }).item?.id)
}


// Thin wrappers so the template keeps the same call signatures (getFormTitle needs the i18n fallback)
const getFormTitleLocalized = (form: unknown): string => getFormTitle(form, t('forms.consultation.untitledForm'))

const openPatientOverviewFromCase = async (caseId: string | null | undefined) => {
  if (!caseId) return

  try {
    const response = await patientCaseApi.getPatientCaseById({ caseId })
    const patientId = response.responseObject?.patient?.id
    if (patientId) {
      router.push({ name: 'patientoverview', params: { patientId } })
    } else {
      console.warn('Patient ID not found in case response')
    }
  } catch (error) {
    console.error('Error fetching patient case:', error)
  }
}

// Computed placeholder for date picker
const datePickerPlaceholder = computed(() => {
  const isDateCleared = !selectedDate.value

  return isDateCleared
    ? t('dashboard.showingAllFutureConsultations', { start: formatLocalizedCustomDate(new Date(new Date().setDate(new Date().getDate() - Number(userStore.daysBeforeConsultations || 7))), 'DD.MM.YYYY') })
    : t('dashboard.selectDateRange')
})

const filteredConsultations = computed(() => {
  if (formCompletionFilter.value === 'all') {
    return consultations.value
  }
  return consultations.value.filter(consultation => {
    const proms = consultation.proms || []
    if (proms.length === 0) {
      return formCompletionFilter.value === 'complete' // Treat as complete if no forms
    }
    const allComplete = proms.every(form => form.patientFormData?.fillStatus === 'complete')
    if (formCompletionFilter.value === 'complete') {
      return allComplete
    }
    if (formCompletionFilter.value === 'incomplete') {
      return !allComplete
    }
    return true
  })
})

// Determine if we should use pagination or scrolling based on item count
const usePagination = computed(() => filteredConsultations.value.length > 50)
const tableHeight = computed(() => usePagination.value ? undefined : '600px')

const fetchConsultations = async () => {
  try {
    let start: string
    let end: string

    // Check if date is cleared (null)
    if (!selectedDate.value) {
      // When date is cleared, show all future consultations from the past week and onwards
      // use per-user setting for how many days to look back
      const daysBefore = Number(userStore.daysBeforeConsultations || 7)
      start = new Date(new Date().setDate(new Date().getDate() - daysBefore)).toISOString()
      end = new Date(2099, 11, 31).toISOString()
      console.log('Date cleared - fetching all future consultations from the past week onwards')
    } else {
      // Use selected date range or fallback to defaults
      start = selectedDate.value[0] ? new Date(selectedDate.value[0]).toISOString() : new Date().toISOString()
      end = selectedDate.value[1] ? new Date(selectedDate.value[1]).toISOString() : new Date(2099, 11, 31).toISOString()
    }

    console.log(`Fetching consultations from ${start} to ${end}`)

    const response = await consultationApi.getAllConsultationsOnDay({ fromDate: start, toDate: end })
    consultations.value = response.responseObject || []
    console.log('Consultations fetched successfully:', consultations.value)
  } catch (error: unknown) {
    let errorMessage = 'An unexpected error occurred'
    if (error instanceof ResponseError) {
      errorMessage = (await error.response.json()).message
    }
    console.error('Error fetching consultations:', errorMessage)
    consultations.value = []
  }
}

// Re-fetch when the tab becomes visible (e.g. clinician returns after patient filled a form)
const onVisibilityChange = () => {
  if (document.visibilityState === 'visible') {
    fetchConsultations()
  }
}

onMounted(async () => {
  try {
    await fetchConsultations()
    console.log('Mounted and consultations fetched')
  } catch (error) {
    console.error('Error during component mount:', error)
  }
  document.addEventListener('visibilitychange', onVisibilityChange)
})

onUnmounted(() => {
  document.removeEventListener('visibilitychange', onVisibilityChange)
})

</script>

<template>
  <v-container id="dashboard-view" data-testid="dashboard-view">
    <h1 id="dashboard-title" data-testid="dashboard-title" class="mb-4">{{ t('dashboard.title') }}</h1>

    <!-- Date Picker and Search -->

    <v-row class="align-center">
      <v-col cols="12" sm="6" md="4">
        <VueDatePicker
                       :title="datePickerPlaceholder"
                       :cancelText="t('buttons.cancelTimeDateText')"
                       :selectText="t('buttons.selectTimeDateText')"
                       :placeholder="datePickerPlaceholder"
                       v-model="selectedDate"
                       @update:model-value="fetchConsultations"
                       @cleared="fetchConsultations"
                       range
                       clearable
                       multi-calendars>
        </VueDatePicker>
        <!-- :locale="locale" -->
      </v-col>
      <v-col cols="12" sm="6" md="4">
        <DashboardSearchDialog />
      </v-col>
      <v-col cols="12" sm="6" md="4" class="d-flex justify-end creation-flow-col">
        <v-tooltip location="bottom" :text="t('buttons.startCreationFlow')">
          <template #activator="{ props }">
            <v-btn
                   v-bind="props"
                   icon
                   color="primary"
                   variant="elevated"
                   class="creation-flow-btn"
                   id="dashboard-start-creation-flow"
                   data-testid="dashboard-start-creation-flow"
                   @click="startCreationFlow">
              <v-icon>mdi-creation</v-icon>
            </v-btn>
          </template>
        </v-tooltip>
      </v-col>
    </v-row>

    <!-- data table -->
    <v-data-table
                  :items="filteredConsultations"
                  :headers="headers"
                  @click:row="onRowClick"
                  show-expand
                  hover
                  density="compact"
                  :sort-by="[{ key: 'dateAndTime' }]"
                  :sort-desc="[true]"
                  :height="tableHeight"
                  :fixed-header="!usePagination"
                  :hide-default-footer="!usePagination"
                  :items-per-page="usePagination ? 25 : -1">
      <template v-slot:header.data-table-expand="{ column }">
        <v-tooltip location="top">
          <template v-slot:activator="{ props }">
            <div v-bind="props" @click="cycleFormCompletionFilter" class="d-flex align-center cursor-pointer">
              <span>{{ column.title }}</span>
              <v-icon right small class="ms-1">{{ formCompletionFilterIcons[formCompletionFilter] }}</v-icon>
            </div>
          </template>
          <span>{{ formCompletionFilterTooltips[formCompletionFilter] }}</span>
        </v-tooltip>
      </template>
      <template v-slot:[`item.data-table-expand`]="{ internalItem, isExpanded, toggleExpand }">
        <v-btn
               v-if="internalItem.raw.proms && internalItem.raw.proms.length > 0"
               :append-icon="isExpanded(internalItem) ? 'mdi-chevron-up' : 'mdi-chevron-down'"
               :text="isExpanded(internalItem) ? 'Collapse' : `Show (${internalItem.raw.proms.length}) Forms`"
               class="text-none"
               color="medium-emphasis"
               size="small"
               variant="text"
               border
               slim
               :style="getCompletionStyle(internalItem.raw.proms)"
               @click.stop="toggleExpand(internalItem)"></v-btn>
      </template>

      <template v-slot:expanded-row="{ columns, item }">
        <tr>
          <td :colspan="columns.length" class="py-2">
            <v-sheet rounded="lg" border>
              <v-table density="compact">
                <tbody>
                  <tr>
                    <th>Form</th>
                    <th>Completion Status</th>
                    <th>Score</th>
                  </tr>

                  <tr v-for="(form, index) in item.proms || []" :key="getFormId(form) || index">
                    <td>
                      Review <RouterLink v-if="getFormId(form)" :to="`/review-form/${getFormId(form)}`" @click.stop>
                        {{ getFormTitleLocalized(form) }}</RouterLink>
                      <span v-else>{{ t('forms.consultation.untitledForm') }}</span>
                    </td>
                    <td>
                      {{ form.patientFormData?.fillStatus === "complete" ?
                        `Completed at ${safeFormatDate(form.patientFormData?.completedAt)}`
                        : 'Not completed' }}
                    </td>
                    <td>{{ form.patientFormData?.totalScore?.rawScore || 'N/A' }}</td>
                  </tr>
                </tbody>
              </v-table>
            </v-sheet>
          </td>
        </tr>
      </template>

      <template v-slot:[`item.patientExternalIds`]="{ item }">
        <v-btn
               variant="text"
               color="primary"
               class="text-none pa-0"
               style="min-width: auto; height: auto;"
               @click.stop="openPatientOverviewFromCase(getCaseIdFromPatientCase(item.patientCaseId) || item.patientCaseId)">
          <span class="text-truncate" style="max-width: 160px; display: inline-block; vertical-align: middle;">
            {{ getPatientExternalIds(item) || t('common.notAvailable') }}
          </span>
        </v-btn>
      </template>
      <template v-slot:[`item.patientCaseId`]="{ item }">
        <div v-if="item.patientCaseId" class="d-flex flex-column gap-1">
          <RouterLink
                      @click.stop
                      :to="{ name: 'patientcaselanding', params: { caseId: getCaseIdFromPatientCase(item.patientCaseId) || item.patientCaseId } }"
                      class="text-body-small">

            {{ getPatientCaseExternalIds(item) || (getCaseIdFromPatientCase(item.patientCaseId) || item.patientCaseId)
            }}
          </RouterLink>
        </div>
        <span v-else>{{ t('dashboard.noPatientCase') }}</span>
      </template>
      <template v-slot:[`item.dateAndTime`]="{ item }">
        {{ safeFormatDate(item.dateAndTime) }}
      </template>

      <template v-slot:[`item.accessInfo`]="{ item }">
        <div v-if="getAccessInfo(item).code || getAccessInfo(item).kioskNumber"
             class="d-flex flex-column gap-1 align-center">
          <div v-if="getAccessInfo(item).code" class="text-body-small font-weight-bold">
            Code: {{ getAccessInfo(item).code }}
          </div>
          <div v-if="getAccessInfo(item).kioskNumber" class="text-body-small">
            Kiosk #{{ getAccessInfo(item).kioskNumber }}
          </div>
        </div>
        <span v-else class="text-body-small text-disabled">-</span>
      </template>

      <template v-slot:[`item.actions`]="{ item }">
        <v-tooltip :text="t('dashboard.openConsultation')" location="top">
          <template v-slot:activator="{ props }">
            <v-icon v-bind="props" color="medium-emphasis" icon="mdi-book-open-variant" size="small"
                    @click.stop="openConsultation(item.id)" class="me-1"></v-icon>
          </template>
        </v-tooltip>
      </template>
    </v-data-table>
  </v-container>
</template>

<style scoped>
.creation-flow-col {
  position: relative;
  z-index: 4;
  overflow: visible;
}

.creation-flow-btn {
  position: relative;
  z-index: 4;
  box-shadow: 0 0 8px 2px rgba(var(--v-theme-primary), 0.35),
    0 2px 6px rgba(0, 0, 0, 0.2);
  transition: box-shadow 0.25s ease, transform 0.2s ease;
}

.creation-flow-btn:hover {
  box-shadow: 0 0 18px 6px rgba(var(--v-theme-primary), 0.65),
    0 4px 12px rgba(0, 0, 0, 0.25);
  transform: scale(1.07);
}

.cursor-pointer {
  cursor: pointer;
}
</style>
