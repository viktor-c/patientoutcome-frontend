<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDateFormat } from '@/composables/useDateFormat'
import ConsultationCard from '@/components/consultation/ConsultationCard.vue'
import type {
  ApiPatientCaseSurgery as PatientCaseSurgery,
  ApiPatientCaseWithDetails as PatientCaseWithDetails,
} from '@/types'

const { t } = useI18n()
const { formatLocalizedCustomDate } = useDateFormat()

// Props
const props = defineProps<{
  patientCase: PatientCaseWithDetails
  patientId: string
}>()

// Emits
const emit = defineEmits<{
  'open-case': [caseId: string | null | undefined]
  'open-consultation': [consultationId: string | null | undefined]
  'update-consultations': []
  'create-consultation': [caseId: string | null | undefined]
  'create-surgery': [caseId: string | null | undefined]
  'edit-surgery': [caseId: string | null | undefined, surgery: PatientCaseSurgery]
  'delete-surgery': [surgeryId: string | null | undefined]
  'delete-case': [caseId: string | null | undefined]
}>()

// Handler for creating consultation
const handleCreateConsultation = () => {
  emit('create-consultation', props.patientCase.id)
}

const handleCreateSurgery = () => {
  emit('create-surgery', props.patientCase.id)
}

const handleEditSurgery = (surgery: PatientCaseSurgery) => {
  emit('edit-surgery', props.patientCase.id, surgery)
}

const handleDeleteSurgery = (surgeryId: string | null | undefined) => {
  emit('delete-surgery', surgeryId)
}

const getSurgeryId = (surgery: unknown): string | null => {
  if (!surgery || typeof surgery !== 'object') return null
  const surgeryRecord = surgery as Record<string, unknown>
  const rawId = surgeryRecord.id

  if (typeof rawId === 'string') return rawId
  if (rawId && typeof rawId === 'object') {
    const idObj = rawId as Record<string, unknown>
    if (typeof idObj._id === 'string') return idObj._id
    if (typeof idObj.id === 'string') return idObj.id
  }

  return null
}

// Helper function to safely format dates
const safeFormatDate = (date: string | null | undefined, format: string = 'DD.MM.YYYY HH:mm'): string => {
  if (!date) return t('common.notAvailable')
  return formatLocalizedCustomDate(date, format)
}

// Helper functions
const getCaseStatusColor = computed((): string => {
  // Use a simple color scheme based on case age
  const createdDate = new Date(props.patientCase.createdAt || '')
  const thirtyDaysAgo = new Date()
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)

  if (createdDate >= thirtyDaysAgo) return 'success'
  return 'warning'
})

const formatDiagnosisList = (diagnoses: string[] | undefined): string => {
  if (!diagnoses || diagnoses.length === 0) return t('common.notAvailable')
  return diagnoses.join(', ')
}

// Event handlers
const handleOpenCase = () => {
  emit('open-case', props.patientCase.id)
}

const handleOpenConsultation = (consultationId: string | null | undefined) => {
  emit('open-consultation', consultationId)
}

const handleDeleteCase = () => {
  emit('delete-case', props.patientCase.id)
}
</script>

<template>
  <v-expansion-panel :value="patientCase.id">
    <!-- Case Header -->
    <v-expansion-panel-title>
      <div class="d-flex align-center w-100">
        <div class="flex-grow-1">
          <div class="d-flex align-center mb-2">
            <v-icon class="me-2">mdi-folder</v-icon>
            <span class="text-title-large">{{ t('patientOverview.case') }} #{{ patientCase.externalId || patientCase.id }}</span>
            <v-chip
                    :color="getCaseStatusColor"
                    size="small"
                    class="ms-2">
              {{ t('patientOverview.caseDetails') }}
            </v-chip>
          </div>
          <div class="text-body-medium text-medium-emphasis">
            <strong>{{ t('patientOverview.mainDiagnosis') }}:</strong>
            {{ formatDiagnosisList(patientCase.mainDiagnosis) }}
          </div>
          <div class="text-body-medium text-medium-emphasis">
            <strong>{{ t('patientOverview.created') }}:</strong>
            {{ safeFormatDate(patientCase.createdAt, 'DD.MM.YYYY') }}
          </div>
        </div>

        <v-btn
               color="primary"
               variant="outlined"
               size="small"
               @click.stop="handleOpenCase"
               class="ms-2">
          {{ t('patientOverview.viewCase') }}
        </v-btn>

        <v-btn
               icon="mdi-trash-can-outline"
               color="error"
               variant="text"
               size="small"
               @click.stop="handleDeleteCase"
               class="ms-2"
               :title="t('buttons.delete')"></v-btn>
      </div>
    </v-expansion-panel-title>

    <!-- Case Content -->
    <v-expansion-panel-text>
      <v-row>
        <!-- Case Details -->
        <v-col cols="6" lg="6">
          <v-card variant="outlined" class="mb-4">
            <v-card-title class="text-title-large">
              <v-icon class="me-2">mdi-information</v-icon>
              {{ t('patientOverview.caseDetails') }}
            </v-card-title>
            <v-card-text>
              <dl class="case-details-grid">
                <div class="case-detail">
                  <dt class="case-detail-label">{{ t('patientOverview.externalId') }}</dt>
                  <dd class="case-detail-value">{{ patientCase.externalId || t('common.notAvailable') }}</dd>
                </div>

                <div class="case-detail">
                  <dt class="case-detail-label">{{ t('patientOverview.mainDiagnosis') }}</dt>
                  <dd class="case-detail-value">
                    <div v-if="patientCase.mainDiagnosis?.length">
                      <v-chip
                              v-for="diagnosis in patientCase.mainDiagnosis"
                              :key="diagnosis"
                              size="small"
                              class="me-1 mb-1">
                        {{ diagnosis }}
                      </v-chip>
                    </div>
                    <span v-else>{{ t('common.notAvailable') }}</span>
                  </dd>
                </div>

                <div v-if="patientCase.mainDiagnosisICD10?.length" class="case-detail">
                  <dt class="case-detail-label">{{ t('patientOverview.mainDiagnosisICD10') }}</dt>
                  <dd class="case-detail-value">
                    <v-chip
                            v-for="icd in patientCase.mainDiagnosisICD10"
                            :key="icd"
                            size="small"
                            variant="outlined"
                            class="me-1 mb-1">
                      {{ icd }}
                    </v-chip>
                  </dd>
                </div>

                <div v-if="patientCase.otherDiagnosis?.length" class="case-detail">
                  <dt class="case-detail-label">{{ t('patientOverview.otherDiagnosis') }}</dt>
                  <dd class="case-detail-value">
                    <v-chip
                            v-for="diagnosis in patientCase.otherDiagnosis"
                            :key="diagnosis"
                            size="small"
                            color="secondary"
                            class="me-1 mb-1">
                      {{ diagnosis }}
                    </v-chip>
                  </dd>
                </div>

                <div class="case-detail">
                  <dt class="case-detail-label">{{ t('patientOverview.medicalHistory') }}</dt>
                  <dd class="case-detail-value">
                    {{ patientCase.medicalHistory || t('common.notAvailable') }}
                  </dd>
                </div>

                <div v-if="patientCase.supervisors?.length" class="case-detail">
                  <dt class="case-detail-label">{{ t('patientOverview.supervisors') }}</dt>
                  <dd class="case-detail-value">
                    <v-chip
                            v-for="(supervisor, supervisorIndex) in patientCase.supervisors"
                            :key="typeof supervisor === 'string' ? supervisor : supervisorIndex"
                            size="small"
                            color="info"
                            class="me-1 mb-1">
                      {{ typeof supervisor === 'string' ? supervisor : supervisor.username || `Supervisor
                      ${supervisorIndex + 1}` }}
                    </v-chip>
                  </dd>
                </div>

                <div v-if="patientCase.notes?.length" class="case-detail">
                  <dt class="case-detail-label">{{ t('patientOverview.notes') }}</dt>
                  <dd class="case-detail-value">
                    {{patientCase.notes.map(note => typeof note === 'string' ? note : note.note || note).join('; ')}}
                  </dd>
                </div>
              </dl>
            </v-card-text>
          </v-card>
          <!-- Surgeries -->
          <v-card variant="outlined">
            <v-card-title class="text-title-large">
              <div class="d-flex align-center w-100">
                <v-icon class="me-2">mdi-content-cut</v-icon>
                {{ t('patientOverview.surgeries') }}
                <v-spacer></v-spacer>
                <v-btn
                       icon="mdi-plus"
                       variant="text"
                       size="small"
                       @click.stop="handleCreateSurgery"
                       :title="t('buttons.surgery')"
                       class="ms-2"></v-btn>
              </div>
            </v-card-title>
            <v-card-text>
              <v-list v-if="patientCase.surgeries?.length">
                <v-list-item
                             v-for="(surgery, surgeryIndex) in patientCase.surgeries"
                             :key="surgery.id || `surgery-${surgeryIndex}`"
                             @click="handleEditSurgery(surgery)">
                  <v-list-item-title>{{ surgery.therapy || t('patientOverview.unnamedSurgery') }}</v-list-item-title>
                  <v-list-item-subtitle>
                    <div>
                      <strong>{{ t('patientOverview.date') }}:</strong> {{ safeFormatDate(surgery.surgeryDate) }}
                    </div>
                    <div v-if="surgery.side">
                      <strong>{{ t('patientOverview.side') }}:</strong> {{ surgery.side }}
                    </div>
                    <div v-if="surgery.anaesthesiaType">
                      <strong>{{ t('patientOverview.anaesthesia') }}:</strong>
                      {{ typeof surgery.anaesthesiaType === 'object' ? surgery.anaesthesiaType.type :
                        surgery.anaesthesiaType }}
                    </div>
                  </v-list-item-subtitle>
                  <template #append>
                    <v-btn
                           icon="mdi-pencil"
                           variant="text"
                           size="small"
                           @click.stop="handleEditSurgery(surgery)"
                           :title="t('buttons.editSurgery')"></v-btn>
                    <v-btn
                           icon="mdi-trash-can-outline"
                           variant="text"
                           color="error"
                           size="small"
                           @click.stop="handleDeleteSurgery(getSurgeryId(surgery))"
                           :title="t('buttons.delete')"></v-btn>
                  </template>
                </v-list-item>
              </v-list>
              <div v-else class="text-medium-emphasis">
                {{ t('cases.noSurgeries') }}
              </div>
            </v-card-text>
          </v-card>
        </v-col>
        <!-- Consultations -->
        <v-col cols="6" lg="6">
          <ConsultationCard
                            :case-id="patientCase.id"
                            :patient-id="patientId"
                            @open-consultation="handleOpenConsultation"
                            @update-consultations="$emit('update-consultations')"
                            @create-consultation="handleCreateConsultation" />
        </v-col>
      </v-row>
    </v-expansion-panel-text>
  </v-expansion-panel>
</template>

<style scoped>
.v-timeline {
  max-height: 600px;
  overflow-y: auto;
}

.v-chip {
  font-weight: 500;
}

.text-title-large {
  font-weight: 600;
}

.case-details-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px 24px;
  margin: 0;
}

.case-detail {
  min-width: 0;
}

.case-detail-label {
  font-size: 0.875rem;
  font-weight: 500;
  line-height: 1.25rem;
}

.case-detail-value {
  margin: 2px 0 0;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
  overflow-wrap: anywhere;
}

@media (max-width: 959px) {
  .case-details-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
