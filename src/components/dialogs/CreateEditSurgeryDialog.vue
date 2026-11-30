<script setup lang="ts">
import { ref, onMounted, watch, onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDateFormat } from '@/composables/useDateFormat'
import { useFormValidation } from '@/composables/useFormValidation'
import type { Dayjs } from 'dayjs'
import {
  type Surgery,
  type CreateSurgerySchema,
  type Blueprint,
  type AnaesthesiaType,
  ResponseError,
  SurgerySideEnum,
  SearchBlueprintsBlueprintForEnum,
} from '@/api'
import type { ApiUserResponse as User } from '@/types'
import { useNotifierStore } from '@/stores/notifierStore'
import { surgeryApi, userApi, blueprintApi } from '@/api'
import { useUserStore } from '@/stores/userStore'
import { dayjs } from '@/utils/dayjs'
import NotesEditor from '@/components/forms/NotesEditor.vue'
import IcdOpsSearchField from '@/components/icdops/IcdOpsSearchField.vue'

const props = defineProps<{
  patientCaseId: string
  surgery?: Surgery | null
  surgeryBlueprintIds?: string[]
  patientCaseData?: {
    mainDiagnosis?: string[]
    mainDiagnosisICD10?: string[]
    otherDiagnosis?: string[]
    otherDiagnosisICD10?: string[]
  } | null
  // Whether to show the form's internal buttons (default: true)
  showButtons?: boolean
}>()

const emit = defineEmits(['submit', 'cancel', 'consultation-blueprints'])

const { t } = useI18n()
const notifierStore = useNotifierStore()
const { formatLocalizedCustomDate } = useDateFormat()
const { validateForm, clearAllErrors, clearFieldError, hasError, getError, getErrorForce, touchField, resetFormState } = useFormValidation()

type SurgeryWithOpsAlias = Surgery & { OPSCodes?: string[] }


const isEditMode = ref(!!(props.surgery && props.surgery.id))

// Watch for changes to props.surgery to update edit mode
watch(() => props.surgery, (newSurgery) => {
  isEditMode.value = !!(newSurgery && newSurgery.id)
  if (isEditMode.value && newSurgery) {
    // Update form with surgery data
    form.value = { ...newSurgery }
    form.value.patientCase = props.patientCaseId

    const normalizedOpsCodes = newSurgery.oPSCodes ?? (newSurgery as SurgeryWithOpsAlias).OPSCodes
    if (Array.isArray(normalizedOpsCodes)) {
      form.value.oPSCodes = [...normalizedOpsCodes]
    } else if (normalizedOpsCodes) {
      form.value.oPSCodes = [normalizedOpsCodes]
    }

    // Handle existing anaesthesia type data
    if (newSurgery.anaesthesiaType) {
      if (typeof newSurgery.anaesthesiaType === 'object' && newSurgery.anaesthesiaType.id) {
        selectedAnaesthesiaTypeIds.value = [newSurgery.anaesthesiaType.id]
      }
    }
  }
}, { immediate: false })

// Helper function to get today's date at 10:00 UTC as ISO datetime
const getTodayAt10UTC = (): string => {
  const today = dayjs().utc().startOf('day').add(10, 'hours')
  return today.toISOString()
}

// Create form data with proper typing
const form = ref<Surgery & { formTemplates?: string[] }>({
  id: null,
  patientCase: props.patientCaseId,
  externalId: '',
  diagnosis: [],
  diagnosisICD10: [],
  therapy: '',
  oPSCodes: [],
  side: 'none' as SurgerySideEnum,
  surgeryDate: new Date().toISOString(), // Today's date in YYYY-MM-DD format
  surgeryTime: 0,
  tourniquet: 0,
  anaesthesiaType: undefined,
  roentgenDosis: 0,
  roentgenTime: '',
  additionalData: [],
  surgeons: [],
})

const users = ref<User[]>([])
const userStore = useUserStore()
const formSubmitted = ref(false)

// Time of day for the surgery (HH:mm)
const timeOfDay = ref<string | null>(null)

// Date picker dialog state and temporary date/time used inside the picker
const dateDialog = ref(false)
const tempDate = ref<Dayjs | null>(null)
const tempTime = ref<string | null>(null)

// Responsive fullscreen for very small devices
const isFullscreen = ref(false)

onMounted(() => {
  const mq = window.matchMedia('(max-width:600px)')
  // Initialize
  isFullscreen.value = mq.matches
  const handler = (e: MediaQueryListEvent) => {
    isFullscreen.value = e.matches
  }
  // Add listener (supports modern browsers)
  if (mq.addEventListener) mq.addEventListener('change', handler)
  else mq.addListener(handler)

  onUnmounted(() => {
    if (mq.removeEventListener) mq.removeEventListener('change', handler)
    else mq.removeListener(handler)
  })
})

const isEditingSurgeryDateInput = ref(false)
const surgeryDateInputDraft = ref('')

const formatSurgeryDateForInput = (rawDate: string | null | undefined): string => {
  if (!rawDate) return ''
  return formatLocalizedCustomDate(rawDate, 'DD.MM.YYYY')
}

const parseSurgeryDateInput = (inputValue: string): string | null | undefined => {
  const value = inputValue.trim()

  if (!value) return null

  // Accept YYYY-MM-DD input
  const isoDateMatch = value.match(/^(\d{4}-\d{2}-\d{2})$/)
  if (isoDateMatch) {
    const utcDateTime = dayjs.utc(`${isoDateMatch[1]} 11:00`, 'YYYY-MM-DD HH:mm')
    if (utcDateTime.isValid()) {
      return utcDateTime.toISOString()
    }
    return undefined
  }

  // Accept localized DD.MM.YYYY input
  const localizedDateMatch = value.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/)
  if (localizedDateMatch) {
    const [, day, month, year] = localizedDateMatch
    const utcDateTime = dayjs.utc(`${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')} 11:00`, 'YYYY-MM-DD HH:mm')
    if (utcDateTime.isValid()) {
      return utcDateTime.toISOString()
    }
    return undefined
  }

  // Accept full ISO datetime input
  if (value.includes('T')) {
    const parsedDate = dayjs(value)
    if (parsedDate.isValid()) {
      return parsedDate.toISOString()
    }
  }

  // Undefined means invalid/incomplete input that should not overwrite the model.
  return undefined
}

const commitSurgeryDateInput = () => {
  const parsed = parseSurgeryDateInput(surgeryDateInputDraft.value)
  if (parsed === undefined) {
    return
  }
  form.value.surgeryDate = parsed
}

watch(
  () => form.value.surgeryDate,
  (newDate) => {
    if (!isEditingSurgeryDateInput.value) {
      surgeryDateInputDraft.value = formatSurgeryDateForInput(newDate)
    }
  },
  { immediate: true }
)

const handleSurgeryDateInputFocus = () => {
  isEditingSurgeryDateInput.value = true
}

const handleSurgeryDateInputBlur = () => {
  commitSurgeryDateInput()
  isEditingSurgeryDateInput.value = false
  surgeryDateInputDraft.value = formatSurgeryDateForInput(form.value.surgeryDate)
}

function openDateDialog() {
  // Initialize tempDate and tempTime from the current surgeryDate
  const raw = form.value.surgeryDate
  if (raw) {
    // Parse as UTC
    const utcDate = dayjs.utc(raw)
    // Store as dayjs object - v-date-picker expects this format
    tempDate.value = utcDate
    tempTime.value = utcDate.format('HH:mm')
  } else {
    tempDate.value = dayjs.utc()
    tempTime.value = '11:00'
  }
  console.debug('Initialized tempDate:', tempDate.value?.format('YYYY-MM-DD'), 'tempTime:', tempTime.value)
  dateDialog.value = true
}

function cancelDateDialog() {
  dateDialog.value = false
}

function saveDateFromDialog() {
  console.debug('Saving date from dialog - raw types:', typeof tempDate.value, typeof tempTime.value)
  console.debug('Saving date from dialog - raw values:', tempDate.value, tempTime.value)

  if (!tempDate.value) {
    notifierStore.notify('Date is required', 'error')
    return
  }

  // tempDate is a dayjs object from v-date-picker, so format it explicitly
  const dateString = tempDate.value.format('YYYY-MM-DD')

  // Always use 11:00 for timezone consistency
  const timeString = '11:00'

  console.debug('Normalized components - Date:', dateString, 'Time:', timeString)

  // Ensure dateString is in YYYY-MM-DD format
  if (!dateString.match(/^\d{4}-\d{2}-\d{2}$/)) {
    console.error('Invalid date format:', dateString)
    notifierStore.notify('Invalid date format', 'error')
    return
  }

  // Construct UTC datetime - parse as UTC to avoid timezone issues
  const utcDateTime = dayjs.utc(`${dateString} ${timeString}`, 'YYYY-MM-DD HH:mm')

  if (!utcDateTime.isValid()) {
    console.error('Failed to parse date/time:', dateString, timeString)
    notifierStore.notify('Invalid date or time', 'error')
    return
  }

  console.debug('Final UTC datetime:', utcDateTime.format(), 'ISO:', utcDateTime.toISOString())

  form.value.surgeryDate = utcDateTime.toISOString()
  dateDialog.value = false
}

// Anaesthesia types management
const availableAnaesthesiaTypes = ref<AnaesthesiaType[]>([])
const selectedAnaesthesiaTypeIds = ref<number[]>([])

// Blueprint-related state
const blueprints = ref<Blueprint[]>([])
const selectedBlueprint = ref<Blueprint | null>(null)
const blueprintSearchQuery = ref('')
const loadingBlueprints = ref(false)

// Side options for dropdown
const sideOptions = [
  { value: 'none', title: t('surgery.side.none') },
  { value: 'left', title: t('surgery.side.left') },
  { value: 'right', title: t('surgery.side.right') },
]

const normalizeSideValue = (value: unknown): SurgerySideEnum => {
  if (Array.isArray(value)) {
    const firstValid = value.find((entry) => entry === 'left' || entry === 'right' || entry === 'none')
    return (firstValid as SurgerySideEnum | undefined) ?? 'none'
  }

  if (value === 'left' || value === 'right' || value === 'none') {
    return value
  }

  return 'none'
}

const updateSideValue = (value: unknown) => {
  form.value.side = normalizeSideValue(value)
}

const applyCaseDiagnosisIcd10Overrides = () => {
  if (!props.patientCaseData) return

  const mergedIcd10 = [
    ...(props.patientCaseData.mainDiagnosisICD10 || []),
    ...(props.patientCaseData.otherDiagnosisICD10 || []),
  ]
    .map((entry) => (entry || '').trim())
    .filter((entry) => entry.length > 0)

  if (mergedIcd10.length > 0) {
    form.value.diagnosisICD10 = [...new Set(mergedIcd10)]
  }
}

// Load available anaesthesia types (this could come from an API in the future)
const loadAnaesthesiaTypes = () => {
  availableAnaesthesiaTypes.value = [
    { id: 1, type: t('surgery.anaesthesia.local') },
    { id: 2, type: t('surgery.anaesthesia.regional') },
    { id: 3, type: t('surgery.anaesthesia.general') },
    { id: 4, type: t('surgery.anaesthesia.sedation') },
  ]
}

async function fetchUsers() {
  try {
    // Only fetch users with role 'doctor'
    const response = await userApi.getUsers({ role: 'doctor' })
    users.value = response.responseObject || []
    // Logging in English as per instructions
    console.log('Users with role doctor fetched successfully:', users.value)
  } catch (error: unknown) {
    let errorMessage = 'An unexpected error occurred'
    let statusCode = 0

    if (error instanceof ResponseError) {
      statusCode = error.response.status
      try {
        const errorBody = await error.response.json()
        errorMessage = errorBody.message || errorMessage
      } catch {
        errorMessage = `HTTP ${statusCode}`
      }
    }

    // 403 = User lacks permission to fetch users list (non-critical)
    if (statusCode === 403) {
      console.warn('Permission denied for fetching users. Dialog will work without users list.')
    } else {
      console.error('Error fetching users:', errorMessage)
    }
    // Dialog can still function without the users list
  }
}

// Blueprint search functionality
const searchBlueprints = async (query: string) => {
  loadingBlueprints.value = true
  try {
    const response = await blueprintApi.searchBlueprints({
      q: query,
      blueprintFor: SearchBlueprintsBlueprintForEnum.Surgery,
      limit: '20'
    })
    blueprints.value = response.responseObject?.blueprints || []
  } catch (error: unknown) {
    let errorMessage = 'An unexpected error occurred'
    if (error instanceof ResponseError) {
      errorMessage = (await error.response.json()).message
    }
    console.error('Error searching blueprints:', errorMessage)
    notifierStore.notify(t('forms.blueprint.fetchError'), 'error')
  } finally {
    loadingBlueprints.value = false
  }
}

// Load default blueprints for surgeries
const loadDefaultBlueprints = async () => {
  loadingBlueprints.value = true
  try {
    const response = await blueprintApi.getBlueprints({
      blueprintFor: SearchBlueprintsBlueprintForEnum.Surgery,
      limit: '20'
    })
    blueprints.value = response.responseObject?.blueprints || []
  } catch (error: unknown) {
    let errorMessage = 'An unexpected error occurred'
    if (error instanceof ResponseError) {
      errorMessage = (await error.response.json()).message
    }
    console.error('Error loading blueprints:', errorMessage)
    notifierStore.notify(t('forms.blueprint.fetchError'), 'error')
  } finally {
    loadingBlueprints.value = false
  }
}

// Load specific blueprint by ID
const loadBlueprintById = async (blueprintId: string) => {
  try {
    const response = await blueprintApi.getBlueprintById({ id: blueprintId })
    if (response.responseObject) {
      return response.responseObject
    }
  } catch (error: unknown) {
    let errorMessage = 'An unexpected error occurred'
    if (error instanceof ResponseError) {
      errorMessage = (await error.response.json()).message
    }
    console.error('Error loading blueprint by ID:', errorMessage)
    notifierStore.notify(t('forms.blueprint.fetchError'), 'error')
  }
  return null
}

// Apply selected blueprint to surgery form
const applyBlueprint = (blueprint: Blueprint) => {
  if (!blueprint.content) return

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const content = blueprint.content as any

  // Preserve the current surgery date and time before applying blueprint
  const currentSurgeryDate = form.value.surgeryDate
  const currentTimeOfDay = timeOfDay.value

  // Apply the blueprint content to surgery form fields
  if (content.diagnosis) {
    form.value.diagnosis = Array.isArray(content.diagnosis)
      ? [...content.diagnosis]
      : [content.diagnosis]
  }

  if (content.diagnosisICD10) {
    form.value.diagnosisICD10 = Array.isArray(content.diagnosisICD10)
      ? [...content.diagnosisICD10]
      : [content.diagnosisICD10]
  }

  if (content.therapy) {
    form.value.therapy = content.therapy
  }

  const blueprintOpsCodes = content.oPSCodes ?? content.OPSCodes
  if (blueprintOpsCodes) {
    form.value.oPSCodes = Array.isArray(blueprintOpsCodes)
      ? [...blueprintOpsCodes]
      : [blueprintOpsCodes]
  }

  if (content.side) {
    form.value.side = normalizeSideValue(content.side)
  }

  if (content.surgeryTime) {
    form.value.surgeryTime = content.surgeryTime
  }

  if (content.tourniquet) {
    form.value.tourniquet = content.tourniquet
  }

  if (content.anaesthesiaType) {
    // Handle anaesthesia type as array of IDs or single ID
    if (Array.isArray(content.anaesthesiaType)) {
      selectedAnaesthesiaTypeIds.value = content.anaesthesiaType.map((type: AnaesthesiaType | number) =>
        typeof type === 'object' ? type.id || 0 : type
      ).filter(Boolean)
    } else if (typeof content.anaesthesiaType === 'object' && content.anaesthesiaType.id) {
      selectedAnaesthesiaTypeIds.value = [content.anaesthesiaType.id]
    } else {
      selectedAnaesthesiaTypeIds.value = [content.anaesthesiaType as number]
    }
  }

  if (content.roentgenDosis) {
    form.value.roentgenDosis = content.roentgenDosis
  }

  if (content.roentgenTime) {
    form.value.roentgenTime = content.roentgenTime
  }

  if (content.additionalData) {
    form.value.additionalData = Array.isArray(content.additionalData)
      ? [...content.additionalData]
      : [content.additionalData]
  }

  // Restore the surgery date and time - preserve user's choice when applying blueprint
  form.value.surgeryDate = currentSurgeryDate
  timeOfDay.value = currentTimeOfDay

  // Patient case ICD10 selections must override blueprint presets.
  applyCaseDiagnosisIcd10Overrides()

  // Extract consultation blueprint IDs if present
  if (content.consultations && Array.isArray(content.consultations)) {
    console.log('Found consultation blueprint IDs in surgery blueprint:', content.consultations)
    emit('consultation-blueprints', content.consultations)
  }

  selectedBlueprint.value = blueprint
  if (props.showButtons !== false) {
    notifierStore.notify(t('forms.blueprint.blueprintApplied'), 'success')
  }
}

// Watch blueprint search query and fetch blueprints
watch(
  blueprintSearchQuery,
  async (newQuery) => {
    if (newQuery.length >= 2) {
      await searchBlueprints(newQuery)
    } else if (newQuery.length === 0) {
      await loadDefaultBlueprints()
    }
  }
)

// Clear field errors when values change
watch(() => form.value.side, (newVal) => {
  const normalizedValue = normalizeSideValue(newVal)
  if (normalizedValue !== newVal) {
    form.value.side = normalizedValue
    return
  }

  if (normalizedValue !== 'none') {
    clearFieldError('side')
  }
})

watch(() => form.value.diagnosisICD10, (newVal) => {
  if (Array.isArray(newVal) && newVal.length > 0) {
    clearFieldError('diagnosisICD10')
  }
}, { deep: true })

watch(() => form.value.surgeryDate, (newVal) => {
  if (newVal) {
    clearFieldError('surgeryDate')
  }
})

onMounted(async () => {
  await fetchUsers()
  await loadDefaultBlueprints()
  loadAnaesthesiaTypes()

  if (isEditMode.value && props.surgery) {
    form.value = { ...props.surgery }
    form.value.patientCase = props.patientCaseId

    const normalizedOpsCodes = props.surgery.oPSCodes ?? (props.surgery as SurgeryWithOpsAlias).OPSCodes
    if (Array.isArray(normalizedOpsCodes)) {
      form.value.oPSCodes = [...normalizedOpsCodes]
    } else if (normalizedOpsCodes) {
      form.value.oPSCodes = [normalizedOpsCodes]
    }

    // Ensure surgeryDate is in YYYY-MM-DD format for HTML date input
    if (props.surgery.surgeryDate) {
      // Extract just the date part if it's an ISO datetime string
      form.value.surgeryDate = props.surgery.surgeryDate
    } else {
      form.value.surgeryDate = getTodayAt10UTC()
    }

    // Handle existing anaesthesia type data
    if (props.surgery.anaesthesiaType) {
      if (typeof props.surgery.anaesthesiaType === 'object' && props.surgery.anaesthesiaType.id) {
        selectedAnaesthesiaTypeIds.value = [props.surgery.anaesthesiaType.id]
      }
    }
  } else {
    // Ensure surgeryDate is properly set for new surgeries with 10:00 default time
    form.value.surgeryDate = getTodayAt10UTC()

    // Initialize diagnosis fields from case data when creating a new surgery
    if (props.patientCaseData) {
      if (props.patientCaseData.mainDiagnosis?.length) {
        form.value.diagnosis = [...props.patientCaseData.mainDiagnosis]
      }
      applyCaseDiagnosisIcd10Overrides()
    }
    // Autoselect current user as surgeon if they are a doctor
    if (userStore.hasRole('doctor')) {
      // Find the user object in users list by username
      const currentUser = users.value.find(u => u.username === userStore.username)
      if (currentUser && currentUser.id) {
        form.value.surgeons = [currentUser.id]
      }
    }
  }

  // If surgery blueprint IDs are provided, load and apply the first one
  if (props.surgeryBlueprintIds && props.surgeryBlueprintIds.length > 0) {
    const firstBlueprintId = props.surgeryBlueprintIds[0]
    const blueprint = await loadBlueprintById(firstBlueprintId)
    if (blueprint) {
      selectedBlueprint.value = blueprint
      applyBlueprint(blueprint)
    }
  }
})

const saveSurgery = async () => {
  let savedSurgery: Surgery | null = null

  try {
    // Commit any in-progress manual date text before validation/submission.
    commitSurgeryDateInput()

    // Mark form as submitted so all fields show validation errors
    formSubmitted.value = true

    const normalizedSide = normalizeSideValue(form.value.side)
    if (normalizedSide !== form.value.side) {
      form.value.side = normalizedSide
    }

    // Clear previous errors
    clearAllErrors()

    // Validate required fields
    const validationRules = {
      diagnosisICD10: [
        (v: unknown) => (Array.isArray(v) && v.length > 0 ? true : 'ICD-10 diagnosis is required'),
      ],
      surgeryDate: [
        (v: unknown) => (v ? true : 'Surgery date is required'),
      ],
      side: [
        (v: unknown) => (normalizeSideValue(v) !== 'none' ? true : 'Side selection is required'),
      ],
    }

    Object.keys(validationRules).forEach((fieldName) => touchField(fieldName))

    if (!validateForm(form.value, validationRules)) {
      notifierStore.notify(t('alerts.validation.failed'), 'error')
      return
    }

    // Convert selected anaesthesia type IDs back to the proper format
    let anaesthesiaTypeForAPI = undefined
    if (selectedAnaesthesiaTypeIds.value.length > 0) {
      // For now, take the first selected type as the backend might expect a single value
      const selectedId = selectedAnaesthesiaTypeIds.value[0]
      const selectedType = availableAnaesthesiaTypes.value.find(type => type.id === selectedId)
      if (selectedType) {
        anaesthesiaTypeForAPI = selectedType
      }
    }

    // Ensure surgeryDate is in YYYY-MM-DD format (date part)
    // VueDatePicker might return a Date object or string
    // use dayjs for locale support and validate date
    let surgeryDateAndTimeString: string = ''
    if (form.value.surgeryDate) {
      const parsedDate = dayjs(form.value.surgeryDate)
      if (parsedDate.isValid()) {
        surgeryDateAndTimeString = parsedDate.toISOString()
      } else {
        throw new Error('Invalid surgery date format')
      }
    } else {
      throw new Error('Surgery date is required')
    }

    // Ensure surgeons is an array of IDs (not objects)
    const surgeonIds = form.value.surgeons?.map(surgeon => {
      // If surgeon is an object, extract the id; otherwise it's already an id string
      if (typeof surgeon === 'object' && surgeon !== null) {
        return (surgeon as unknown as User).id || ''
      }
      return surgeon as string
    }).filter(Boolean) || []

    const diagnosisValues = Array.isArray(form.value.diagnosisICD10)
      ? [...form.value.diagnosisICD10]
      : []

    // Prepare the data for API call
    const surgeryData: CreateSurgerySchema = {
      externalId: form.value.externalId,
      diagnosis: diagnosisValues,
      diagnosisICD10: form.value.diagnosisICD10,
      therapy: form.value.therapy,
      oPSCodes: form.value.oPSCodes,
      side: normalizedSide,
      surgeryDate: surgeryDateAndTimeString,
      surgeryTime: form.value.surgeryTime,
      tourniquet: form.value.tourniquet,
      anaesthesiaType: anaesthesiaTypeForAPI,
      roentgenDosis: form.value.roentgenDosis,
      roentgenTime: form.value.roentgenTime,
      additionalData: form.value.additionalData?.map(note => ({
        ...note,
        createdBy: note.createdBy || undefined
      })) || [],
      surgeons: surgeonIds,
      patientCase: form.value.patientCase,
    }

    let response

    if (isEditMode.value && form.value.id) {
      response = await surgeryApi.updateSurgeryById({
        surgeryId: form.value.id,
        updateSurgeryByIdRequest: surgeryData,
      })
      console.log('Surgery updated successfully:', response)
      if (props.showButtons !== false) {
        notifierStore.notify(t('alerts.surgery.updated'), 'success')
      }
    } else {
      response = await surgeryApi.createSurgery({
        createSurgerySchema: surgeryData,
      })
      console.log('Surgery created successfully:', response)
      if (props.showButtons !== false) {
        notifierStore.notify(t('alerts.surgery.created'), 'success')
      }
    }

    savedSurgery = response.responseObject ?? null
  } catch (error: unknown) {
    let errorMessage = 'An unexpected error occurred'
    if (error instanceof ResponseError) {
      errorMessage = (await error.response.json()).message
    }
    console.error('Error saving surgery:', errorMessage)
    notifierStore.notify(t('alerts.surgery.saveFailed'), 'error')
    return
  }

  if (!savedSurgery) {
    console.error('Surgery saved but no response payload was returned')
    notifierStore.notify(t('alerts.surgery.saveFailed'), 'error')
    return
  }

  emit('submit', savedSurgery)
}

// Save surgery and move to next step
const saveSurgeryAndNextStep = async () => {
  await saveSurgery()
  // The parent will handle moving to the next step
}

// Expose function for external access
defineExpose({
  submit: saveSurgery,
  resetFormState: () => {
    clearAllErrors()
    resetFormState()
    formSubmitted.value = false
  }
})
</script>

<template>
  <v-card id="surgery-dialog" data-testid="surgery-dialog">
    <v-card-title id="surgery-dialog-title">
      {{ isEditMode ? t('surgery.edit') : t('surgery.add') }}
    </v-card-title>
    <v-card-text>
      <!-- Blueprint Selection Section -->
      <v-autocomplete v-if="!isEditMode" class="mb-4"
                      v-model="selectedBlueprint"
                      v-model:search="blueprintSearchQuery"
                      :items="blueprints"
                      :loading="loadingBlueprints"
                      :label="t('forms.blueprint.selectBlueprint')"
                      :placeholder="t('forms.blueprint.searchBlueprintsPlaceholder')"
                      :no-data-text="t('forms.blueprint.noBlueprints')"
                      item-title="title"
                      item-value="id"
                      return-object
                      clearable
                      variant="underlined"
                      @update:model-value="(blueprint) => blueprint && applyBlueprint(blueprint)">
        <template v-slot:item="{ props, item }">
          <v-list-item v-bind="props" :title="item.title" :subtitle="item.description">
          </v-list-item>
        </template>
      </v-autocomplete>

      <v-form @submit.prevent="saveSurgery">
        <!-- Basic Information -->
        <v-row>
          <v-col cols="12" md="6">
            <v-text-field
                          v-model="form.externalId"
                          id="surgery-external-id"
                          data-testid="surgery-external-id"
                          :label="t('surgery.externalId')"
                          outlined
                          dense></v-text-field>
          </v-col>
          <v-col cols="12" md="6">
            <v-text-field
                          v-model="form.therapy"
                          id="surgery-therapy"
                          data-testid="surgery-therapy"
                          :label="t('surgery.therapy')"
                          outlined
                          dense
                          required></v-text-field>
          </v-col>
        </v-row>

        <!-- Surgery Date and Side -->
        <v-row>
          <v-col cols="12" md="6">
            <!-- Text field for surgery date with manual input support -->
            <v-text-field
                          v-model="surgeryDateInputDraft"
                          :label="t('surgery.surgeryDate')"
                          :placeholder="t('forms.hints.dateFormat')"
                          outlined
                          dense
                          :hint="t('forms.hints.required') + ' (Time fixed to 11:00 UTC internally)'"
                          persistent-hint
                          :error="hasError('surgeryDate')"
                          :error-messages="hasError('surgeryDate') ? [getError('surgeryDate')] : []"
                          @focus="handleSurgeryDateInputFocus"
                          @blur="handleSurgeryDateInputBlur">
              <template #append-inner>
                <v-btn
                       icon="mdi-calendar"
                       variant="text"
                       size="small"
                       @click.stop="openDateDialog"
                       :title="t('surgery.selectDate')" />
              </template>
            </v-text-field>

            <!-- Small dialog containing the Vuetify date picker and a time picker -->
            <!-- width set larger for big screens; card has max-width to remain responsive on small screens -->
            <v-dialog v-model="dateDialog" persistent :fullscreen="isFullscreen" max-width="400px">
              <v-card class="pa-2" style="max-width:95vw;">
                <v-card-title>{{ t('surgery.surgeryDate') }}</v-card-title>
                <v-card-text>
                  <v-date-picker v-model="tempDate" show-adjacent-months first-day-of-week="0" show-week />
                  <!-- <v-col cols="12" md="5" class="d-flex flex-column justify-center">
                      <v-time-picker v-model="tempTime" format="24hr" /> -->
                </v-card-text>
                <v-card-actions>
                  <v-spacer />
                  <v-btn text @click="cancelDateDialog">{{ t('buttons.cancelTimeDateText') }}</v-btn>
                  <v-btn text color="primary" @click="saveDateFromDialog">
                    {{ t('buttons.selectTimeDateText') }}</v-btn>
                </v-card-actions>
              </v-card>
            </v-dialog>

          </v-col>
          <v-col cols="12" md="6">
            <v-select
                      :model-value="normalizeSideValue(form.side)"
                      @update:modelValue="updateSideValue"
                      :items="sideOptions"
                      item-value="value"
                      item-title="title"
                      :label="t('surgery.sideLabel')"
                      outlined
                      dense
                      required
                      :class="{ 'operation-side-select': hasError('side') }"
                      :base-color="hasError('side') ? 'error' : undefined"
                      :color="hasError('side') ? 'error' : undefined"
                      :hint="t('forms.hints.required')"
                      persistent-hint
                      :error="hasError('side')"
                      :error-messages="hasError('side') ? [formSubmitted ? getErrorForce('side') : getError('side')] : []"></v-select>
          </v-col>
        </v-row>

        <!-- Diagnosis ICD-10 and OPS Codes -->
        <v-row>
          <v-col cols="12" md="6">
            <IcdOpsSearchField
                               type="icd"
                               :label="t('surgery.diagnosisICD10')"
                               v-model="form.diagnosisICD10"
                               multiple
                               chips
                               clearable
                               closable-chips />
          </v-col>
          <v-col cols="12" md="6">
            <IcdOpsSearchField
                               type="ops"
                               :label="t('surgery.oPSCodes')"
                               v-model="form.oPSCodes"
                               multiple
                               chips
                               clearable
                               closable-chips />
          </v-col>
        </v-row>

        <!-- Surgery Details -->
        <v-row>
          <v-col cols="12" md="6">
            <v-autocomplete
                            v-model="selectedAnaesthesiaTypeIds"
                            :items="availableAnaesthesiaTypes"
                            item-value="id"
                            item-title="type"
                            :label="t('surgery.anaesthesiaType')"
                            multiple
                            chips
                            closable-chips
                            outlined
                            dense
                            clearable>
              <template v-slot:selection="{ item }">
                              <v-chip>{{ item.type }}</v-chip>
              </template>
            </v-autocomplete>
          </v-col>

          <v-col cols="12" md="3">
            <v-text-field
                          v-model.number="form.surgeryTime"
                          :label="t('surgery.surgeryTime')"
                          type="number"
                          suffix="min"
                          outlined
                          dense></v-text-field>
          </v-col>
          <v-col cols="12" md="3">
            <v-text-field
                          v-model.number="form.tourniquet"
                          :label="t('surgery.tourniquet')"
                          type="number"
                          suffix="min"
                          outlined
                          dense></v-text-field>
          </v-col>
        </v-row>

        <!-- Surgeons and Radiology Information -->
        <v-row>
          <v-col cols="12" md="6" lg="6">
            <v-autocomplete
                            v-model="form.surgeons"
                            :items="users"
                            item-value="id"
                            item-title="name"
                            :label="t('surgery.surgeons')"
                            multiple
                            chips
                            closable-chips
                            outlined
                            dense></v-autocomplete>
          </v-col>
          <v-col cols="12" md="3" lg="3">
            <v-text-field
                          v-model.number="form.roentgenDosis"
                          :label="t('surgery.roentgenDosis')"
                          type="number"
                          suffix="mGy"
                          outlined
                          dense></v-text-field>
          </v-col>
          <v-col cols="12" md="3" lg="3">
            <v-text-field
                          v-model="form.roentgenTime"
                          :label="t('surgery.roentgenTime')"
                          outlined
                          dense></v-text-field>
          </v-col>
        </v-row>

        <!-- Additional Notes -->
        <NotesEditor
                     v-if="form.additionalData"
                     v-model:notes="form.additionalData"
                     :title="t('surgery.additionalNotes')"
                     :add-button-text="t('surgery.addNote')" />

        <div v-if="props.showButtons !== false" class="d-flex gap-2 mt-4">
          <v-btn
                 v-if="isEditMode"
                 id="surgery-save"
                 data-testid="surgery-save"
                 color="primary"
                 variant="elevated"
                 @click="saveSurgery">
            {{ t('buttons.saveChanges') }}
          </v-btn>
          <v-btn
                 v-else
                 id="surgery-save-and-next"
                 data-testid="surgery-save-and-next"
                 color="primary"
                 variant="elevated"
                 @click="saveSurgeryAndNextStep">
            {{ t('buttons.saveAndNextStep') }}
          </v-btn>
          <v-btn color="error" variant="outlined" @click="emit('cancel')">
            {{ t('buttons.cancel') }}
          </v-btn>
        </div>
      </v-form>
    </v-card-text>
  </v-card>
</template>

<style scoped>
/* Ensure VueDatePicker fits nicely with Vuetify styling */
:deep(.dp__input) {
  border: 1px solid rgba(0, 0, 0, 0.38);
  border-radius: 4px;
  padding: 12px 16px;
  font-size: 16px;
}

:deep(.dp__input:hover) {
  border-color: rgba(0, 0, 0, 0.87);
}

:deep(.dp__input:focus) {
  border-color: rgb(var(--v-theme-primary));
  border-width: 2px;
  outline: none;
}

.operation-side-select :deep(.v-field) {
  box-shadow: 0 0 0 2px rgba(var(--v-theme-error), 0.18);
  border-radius: 4px;
}

.operation-side-select :deep(.v-field__outline) {
  --v-field-border-opacity: 1;
}

.operation-side-select :deep(.v-label) {
  color: rgb(var(--v-theme-error));
}
</style>
