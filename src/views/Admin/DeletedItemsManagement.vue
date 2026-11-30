<script setup lang="ts">
import { ref, onMounted, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  ResponseError,
  type Patient,
} from '@/api'
import type { ApiPatientCaseWithDetails, ApiConsultationForm } from '@/types'
import { extractObjectId } from '@/utils/formDataUtils'
import { formatDateTimeForLocale } from '@/utils/localeDateTime'
import { useNotifierStore } from '@/stores/notifierStore'
import { patientApi, caseApi, formApi } from '@/api'

const { t } = useI18n()
const notifierStore = useNotifierStore()

// Active tab
const activeTab = ref('deletedPatients')

// Deleted patients state
const deletedPatients = ref<Patient[]>([])
const patientsPage = ref(1)
const patientsLimit = ref(10)
const patientsTotalPages = ref(0)
const patientsTotal = ref(0)

// Deleted cases state
const deletedCases = ref<ApiPatientCaseWithDetails[]>([])
const casesPage = ref(1)
const casesLimit = ref(10)
const casesTotalPages = ref(0)
const casesTotal = ref(0)

// Deleted forms state
const deletedForms = ref<ApiConsultationForm[]>([])
const formsPage = ref(1)
const formsLimit = ref(10)
const formsTotalPages = ref(0)
const formsTotal = ref(0)

const isObjectWithKeys = (value: unknown): value is Record<string, unknown> => {
  return typeof value === 'object' && value !== null
}


const casePatientDisplay = (patient: unknown): string => {
  if (typeof patient === 'string') return patient
  if (!isObjectWithKeys(patient)) return '-'

  const externalPatientId = patient.externalPatientId
  if (Array.isArray(externalPatientId) && typeof externalPatientId[0] === 'string' && externalPatientId[0]) {
    return externalPatientId[0]
  }

  return extractObjectId(patient) || '-'
}

const caseIdForActions = (item: ApiPatientCaseWithDetails): string => {
  return extractObjectId(item) || item.id || ''
}

const casePatientIdForActions = (item: ApiPatientCaseWithDetails): string => {
  return extractObjectId(item.patient) || ''
}

const formConsultationDisplay = (consultationId: unknown): string => {
  if (typeof consultationId === 'string') return consultationId
  return extractObjectId(consultationId) || '-'
}

const formDeletedByDisplay = (deletedBy: unknown): string => {
  if (typeof deletedBy === 'string') return deletedBy
  if (!isObjectWithKeys(deletedBy)) return '-'

  const username = deletedBy.username
  if (typeof username === 'string' && username.length > 0) return username

  return extractObjectId(deletedBy) || '-'
}

const formIdForActions = (item: ApiConsultationForm): string => {
  return extractObjectId(item) || ''
}

const formatDateTime = (value?: string | null): string => {
  return formatDateTimeForLocale(value, '-')
}

// Fetch deleted patients
const fetchDeletedPatients = async () => {
  try {
    const response = await patientApi.getDeletedPatients({
      page: String(patientsPage.value),
      limit: String(patientsLimit.value)
    })

    if (response.responseObject) {
      deletedPatients.value = response.responseObject.patients || []
      patientsTotal.value = response.responseObject.total || deletedPatients.value.length
      patientsTotalPages.value = response.responseObject.totalPages || 1
    }
  } catch (error: unknown) {
    let errorMessage = 'An unexpected error occurred'
    if (error instanceof ResponseError) {
      errorMessage = (await error.response.json()).message
    }
    console.error('Error fetching deleted patients:', errorMessage)
    notifierStore.notify(t('alerts.patient.fetchDeletedFailed'), 'error')
  }
}

// Fetch deleted cases
const fetchDeletedCases = async () => {
  try {
    const response = await caseApi.getDeletedCases({
      page: String(casesPage.value),
      limit: String(casesLimit.value)
    })

    if (response.responseObject) {
      deletedCases.value = response.responseObject.cases || []
      casesTotal.value = response.responseObject.total || deletedCases.value.length
      casesTotalPages.value = response.responseObject.totalPages || 1
    }
  } catch (error: unknown) {
    let errorMessage = 'An unexpected error occurred'
    if (error instanceof ResponseError) {
      errorMessage = (await error.response.json()).message
    }
    console.error('Error fetching deleted cases:', errorMessage)
    notifierStore.notify(t('alerts.case.fetchDeletedFailed'), 'error')
  }
}

// Fetch deleted forms
const fetchDeletedForms = async () => {
  try {
    const response = await formApi.getDeletedForms({
      page: String(formsPage.value),
      limit: String(formsLimit.value)
    })

    if (response.responseObject) {
      deletedForms.value = response.responseObject.forms || []
      formsTotal.value = response.responseObject.totalScore || deletedForms.value.length
      formsTotalPages.value = response.responseObject.totalPages || 1
    }
  } catch (error: unknown) {
    let errorMessage = 'An unexpected error occurred'
    if (error instanceof ResponseError) {
      errorMessage = (await error.response.json()).message
    }
    console.error('Error fetching deleted forms:', errorMessage)
    notifierStore.notify(t('alerts.form.fetchDeletedFailed'), 'error')
  }
}

// Restore a single patient
const restorePatient = async (patientId: string) => {
  try {
    await patientApi.restorePatient({ id: patientId })
    notifierStore.notify(t('alerts.patient.restored'), 'success')
    fetchDeletedPatients()
  } catch (error: unknown) {
    let errorMessage = 'An unexpected error occurred'
    if (error instanceof ResponseError) {
      errorMessage = (await error.response.json()).message
    }
    console.error('Error restoring patient:', errorMessage)
    notifierStore.notify(t('alerts.patient.restoreFailed'), 'error')
  }
}

// Permanently delete a patient
const permanentDeletePatient = async (patientId: string) => {
  if (!confirm(t('alerts.patient.confirmPermanentDelete'))) return

  try {
    await patientApi.deletePatient({ id: patientId })
    notifierStore.notify(t('alerts.patient.permanentlyDeleted'), 'success')
    fetchDeletedPatients()
  } catch (error: unknown) {
    let errorMessage = 'An unexpected error occurred'
    if (error instanceof ResponseError) {
      errorMessage = (await error.response.json()).message
    }
    console.error('Error permanently deleting patient:', errorMessage)
    notifierStore.notify(t('alerts.patient.deleteFailed'), 'error')
  }
}

// Restore a single case
const restoreCase = async (caseId: string) => {
  try {
    await caseApi.restoreCase({ caseId })
    notifierStore.notify(t('alerts.case.restored'), 'success')
    fetchDeletedCases()
  } catch (error: unknown) {
    let errorMessage = 'An unexpected error occurred'
    if (error instanceof ResponseError) {
      errorMessage = (await error.response.json()).message
    }
    console.error('Error restoring case:', errorMessage)
    notifierStore.notify(t('alerts.case.restoreFailed'), 'error')
  }
}

// Permanently delete a case
const permanentDeleteCase = async (patientId: string, caseId: string) => {
  if (!confirm(t('alerts.case.confirmPermanentDelete'))) return

  try {
    await caseApi.deletePatientCaseById({ patientId, caseId })
    notifierStore.notify(t('alerts.case.permanentlyDeleted'), 'success')
    fetchDeletedCases()
  } catch (error: unknown) {
    let errorMessage = 'An unexpected error occurred'
    if (error instanceof ResponseError) {
      errorMessage = (await error.response.json()).message
    }
    console.error('Error permanently deleting case:', errorMessage)
    notifierStore.notify(t('alerts.case.deleteFailed'), 'error')
  }
}

// Restore a single form
const restoreForm = async (formId: string) => {
  try {
    await formApi.restoreForm({ formId })
    notifierStore.notify(t('alerts.form.restored'), 'success')
    fetchDeletedForms()
  } catch (error: unknown) {
    let errorMessage = 'An unexpected error occurred'
    if (error instanceof ResponseError) {
      errorMessage = (await error.response.json()).message
    }
    console.error('Error restoring form:', errorMessage)
    notifierStore.notify(t('alerts.form.restoreFailed'), 'error')
  }
}

// Permanently delete a form
const permanentDeleteForm = async (formId: string) => {
  if (!confirm(t('alerts.form.confirmPermanentDelete'))) return

  try {
    await formApi.deleteForm({ formId })
    notifierStore.notify(t('alerts.form.permanentlyDeleted'), 'success')
    fetchDeletedForms()
  } catch (error: unknown) {
    let errorMessage = 'An unexpected error occurred'
    if (error instanceof ResponseError) {
      errorMessage = (await error.response.json()).message
    }
    console.error('Error permanently deleting form:', errorMessage)
    notifierStore.notify(t('alerts.form.deleteFailed'), 'error')
  }
}

// Load data on mount and watch tab changes
onMounted(() => {
  fetchDeletedPatients()
})

// Watch for tab changes
watch(activeTab, (newTab) => {
  if (newTab === 'deletedCases') {
    fetchDeletedCases()
  } else if (newTab === 'deletedForms') {
    fetchDeletedForms()
  }
})

</script>

<template>
  <v-container class="w-100" id="admin-deleted-items" data-testid="admin-deleted-items">
    <v-card>
      <v-card-title class="text-headline-small">
        {{ t('admin.deletedItemsManagement.title') }}
      </v-card-title>

      <v-tabs v-model="activeTab" bg-color="primary">
        <v-tab value="deletedPatients">{{ t('admin.deletedItemsManagement.deletedPatients') }}</v-tab>
        <v-tab value="deletedCases" @click="fetchDeletedCases">{{ t('admin.deletedItemsManagement.deletedCases')
        }}</v-tab>
        <v-tab value="deletedForms" @click="fetchDeletedForms">{{ t('admin.deletedItemsManagement.deletedForms')
        }}</v-tab>
      </v-tabs>

      <v-card-text>
        <v-tabs-window v-model="activeTab">
          <!-- Deleted Patients Tab -->
          <v-tabs-window-item value="deletedPatients">
            <v-data-table
                          :headers="[
                            { title: t('forms.externalId'), key: 'externalPatientId', sortable: false },
                            { title: t('forms.sex'), key: 'sex', sortable: false },
                            { title: t('common.deletedAt'), key: 'deletedAt', sortable: false },
                            { title: t('common.actions'), key: 'actions', sortable: false, align: 'end' }
                          ]"
                          :items="deletedPatients"
                          :items-length="patientsTotal"
                          :items-per-page="patientsLimit"
                          :page="patientsPage"
                          hide-default-footer
                          class="elevation-1">
              <template #item.externalPatientId="{ item }">
                {{ item.externalPatientId?.[0] || '-' }}
              </template>

              <template #item.sex="{ item }">
                {{ item.sex || '-' }}
              </template>

              <template #item.deletedAt="{ item }">
                {{ formatDateTime(item.deletedAt) }}
              </template>

              <template #item.actions="{ item }">
                <div class="d-flex justify-end ga-2">
                  <v-btn
                         size="small"
                         color="success"
                         variant="text"
                         icon="mdi-restore"
                         @click="restorePatient(item.id!)">
                  </v-btn>
                  <v-btn
                         size="small"
                         color="error"
                         variant="text"
                         icon="mdi-delete-forever"
                         @click="permanentDeletePatient(item.id!)">
                  </v-btn>
                </div>
              </template>

              <template #bottom>
                <div class="d-flex justify-center align-center pa-4">
                  <v-pagination
                                v-model="patientsPage"
                                :length="patientsTotalPages"
                                :total-visible="7"
                                @update:modelValue="fetchDeletedPatients">
                  </v-pagination>
                  <span class="ml-4 text-body-small">
                    {{ t('pagination.showing', {
                      start: (patientsPage - 1) * patientsLimit + 1,
                      end: Math.min(patientsPage * patientsLimit, patientsTotal),
                      total: patientsTotal
                    }) }}
                  </span>
                </div>
              </template>
            </v-data-table>
          </v-tabs-window-item>

          <!-- Deleted Cases Tab -->
          <v-tabs-window-item value="deletedCases">
            <v-data-table
                          :headers="[
                            { title: t('forms.externalId'), key: 'externalId', sortable: false },
                            { title: t('common.patient'), key: 'patient', sortable: false },
                            { title: t('common.deletedAt'), key: 'deletedAt', sortable: false },
                            { title: t('common.actions'), key: 'actions', sortable: false, align: 'end' }
                          ]"
                          :items="deletedCases"
                          :items-length="casesTotal"
                          :items-per-page="casesLimit"
                          :page="casesPage"
                          hide-default-footer
                          class="elevation-1">
              <template #item.externalId="{ item }">
                {{ item.externalId || '-' }}
              </template>

              <template #item.patient="{ item }">
                {{ casePatientDisplay(item.patient) }}
              </template>

              <template #item.deletedAt="{ item }">
                {{ formatDateTime(item.deletedAt) }}
              </template>

              <template #item.actions="{ item }">
                <div class="d-flex justify-end ga-2">
                  <v-btn
                         size="small"
                         color="success"
                         variant="text"
                         icon="mdi-restore"
                         @click="restoreCase(caseIdForActions(item))">
                  </v-btn>
                  <v-btn
                         size="small"
                         color="error"
                         variant="text"
                         icon="mdi-delete-forever"
                         @click="permanentDeleteCase(casePatientIdForActions(item), caseIdForActions(item))">
                  </v-btn>
                </div>
              </template>

              <template #bottom>
                <div class="d-flex justify-center align-center pa-4">
                  <v-pagination
                                v-model="casesPage"
                                :length="casesTotalPages"
                                :total-visible="7"
                                @update:modelValue="fetchDeletedCases">
                  </v-pagination>
                  <span class="ml-4 text-body-small">
                    {{ t('pagination.showing', {
                      start: (casesPage - 1) * casesLimit + 1,
                      end: Math.min(casesPage * casesLimit, casesTotal),
                      total: casesTotal
                    }) }}
                  </span>
                </div>
              </template>
            </v-data-table>
          </v-tabs-window-item>

          <!-- Deleted Forms Tab -->
          <v-tabs-window-item value="deletedForms">
            <v-data-table
                          :headers="[
                            { title: t('forms.consultation.formTitle'), key: 'title', sortable: false },
                            { title: t('common.consultation'), key: 'consultationId', sortable: false },
                            { title: t('common.deletedBy'), key: 'deletedBy', sortable: false },
                            { title: t('common.deletionReason'), key: 'deletionReason', sortable: false },
                            { title: t('common.deletedAt'), key: 'deletedAt', sortable: false },
                            { title: t('common.actions'), key: 'actions', sortable: false, align: 'end' }
                          ]"
                          :items="deletedForms"
                          :items-length="formsTotal"
                          :items-per-page="formsLimit"
                          :page="formsPage"
                          hide-default-footer
                          class="elevation-1">
              <template #item.title="{ item }">
                {{ item.title || '-' }}
              </template>

              <template #item.consultationId="{ item }">
                {{ formConsultationDisplay(item.consultationId) }}
              </template>

              <template #item.deletedBy="{ item }">
                {{ formDeletedByDisplay(item.deletedBy) }}
              </template>

              <template #item.deletionReason="{ item }">
                <v-tooltip location="top">
                  <template #activator="{ props }">
                    <span v-bind="props" class="text-truncate d-inline-block" style="max-width: 200px;">
                      {{ item.deletionReason || '-' }}
                    </span>
                  </template>
                  <span>{{ item.deletionReason || '-' }}</span>
                </v-tooltip>
              </template>

              <template #item.deletedAt="{ item }">
                {{ formatDateTime(item.deletedAt) }}
              </template>

              <template #item.actions="{ item }">
                <div class="d-flex justify-end ga-2">
                  <v-btn
                         size="small"
                         color="success"
                         variant="text"
                         icon="mdi-restore"
                         @click="restoreForm(formIdForActions(item))">
                  </v-btn>
                  <v-btn
                         size="small"
                         color="error"
                         variant="text"
                         icon="mdi-delete-forever"
                         @click="permanentDeleteForm(formIdForActions(item))">
                  </v-btn>
                </div>
              </template>

              <template #bottom>
                <div class="d-flex justify-center align-center pa-4">
                  <v-pagination
                                v-model="formsPage"
                                :length="formsTotalPages"
                                :total-visible="7"
                                @update:modelValue="fetchDeletedForms">
                  </v-pagination>
                  <span class="ml-4 text-body-small">
                    {{ t('pagination.showing', {
                      start: (formsPage - 1) * formsLimit + 1,
                      end: Math.min(formsPage * formsLimit, formsTotal),
                      total: formsTotal
                    }) }}
                  </span>
                </div>
              </template>
            </v-data-table>
          </v-tabs-window-item>
        </v-tabs-window>
      </v-card-text>
    </v-card>
  </v-container>
</template>
