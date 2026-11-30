<template>
  <v-container id="admin-department-management" data-testid="admin-department-management">
    <v-card>
      <v-card-title id="admin-department-management-title">
        <v-icon start>mdi-domain</v-icon>
        {{ t('departmentManagement.title') }}
      </v-card-title>

      <v-card-text>
        <v-alert type="info" variant="tonal" class="mb-4">
          {{ t('departmentManagement.description') }}
        </v-alert>

        <!-- Add New Department Button -->
        <v-row class="mb-4">
          <v-col>
            <v-btn
              color="primary"
              id="department-add"
              data-testid="department-add"
              @click="openCreateDialog"
              prepend-icon="mdi-plus"
            >
              {{ t('departmentManagement.addDepartment') }}
            </v-btn>
          </v-col>
        </v-row>

        <!-- Departments Table -->
        <v-data-table
          :headers="headers"
          :items="departments"
          :loading="loading"
          :items-per-page="10"
          class="elevation-1"
        >
          <template #[`item.departmentType`]="{ item }">
            <v-chip
              :color="item.departmentType === 'center' ? 'primary' : 'secondary'"
              size="small"
              variant="tonal"
            >
              {{ item.departmentType === 'center' ? t('departmentManagement.types.center') : t('departmentManagement.types.department') }}
            </v-chip>
          </template>
          <template #[`item.actions`]="{ item }">
            <v-btn
              icon="mdi-pencil"
              size="small"
              variant="text"
              @click="openEditDialog(item)"
            />
            <v-btn
              icon="mdi-delete"
              size="small"
              variant="text"
              color="error"
              @click="confirmDelete(item)"
            />
          </template>
        </v-data-table>
      </v-card-text>
    </v-card>

    <!-- Create/Edit Dialog -->
    <v-dialog v-model="dialog" max-width="600px">
      <v-card id="department-dialog" data-testid="department-dialog">
        <v-card-title id="department-dialog-title">
          <span class="text-headline-small">{{ dialogTitle }}</span>
        </v-card-title>

        <v-card-text>
          <v-form ref="formRef">
            <v-text-field
              v-model="editedDepartment.name"
              id="department-name"
              data-testid="department-name"
              :label="t('departmentManagement.fields.name')"
              :rules="[rules.required]"
              required
            />

            <v-text-field
              v-model="editedDepartment.shortName"
              id="department-short-name"
              data-testid="department-short-name"
              :label="t('departmentManagement.fields.shortName')"
            />

            <v-select
              v-model="editedDepartment.departmentType"
              id="department-type"
              data-testid="department-type"
              :items="departmentTypes"
              item-value="value"
              item-title="title"
              :label="t('departmentManagement.fields.type')"
              :disabled="editedIndex !== -1 && editedDepartment.hasChildDepartments"
              :hint="editedIndex !== -1 && editedDepartment.hasChildDepartments ? t('departmentManagement.cannotChangeTypeHint') : ''"
              persistent-hint
              required
            />

            <v-select
              v-if="editedDepartment.departmentType === 'department'"
              v-model="editedDepartment.center"
              id="department-center"
              data-testid="department-center"
              :items="centers"
              item-value="id"
              item-title="name"
              :label="t('departmentManagement.fields.center')"
              clearable
            />

            <v-select
              v-model="selectedTemplateIds"
              :items="formTemplates"
              item-value="id"
              item-title="title"
              :label="t('departmentManagement.fields.formTemplates')"
              :hint="t('departmentManagement.templateSelectionHint')"
              :loading="loadingTemplateOptions"
              chips
              closable-chips
              clearable
              multiple
              persistent-hint
            />

            <v-textarea
              v-model="editedDepartment.description"
              id="department-description"
              data-testid="department-description"
              :label="t('departmentManagement.fields.description')"
              rows="3"
            />

            <v-text-field
              v-model="editedDepartment.contactEmail"
              id="department-contact-email"
              data-testid="department-contact-email"
              :label="t('departmentManagement.fields.contactEmail')"
              :rules="[rules.email]"
              type="email"
            />

            <v-text-field
              v-model="editedDepartment.contactPhone"
              id="department-contact-phone"
              data-testid="department-contact-phone"
              :label="t('departmentManagement.fields.contactPhone')"
              type="tel"
            />
          </v-form>
        </v-card-text>

        <v-card-actions>
          <v-spacer />
          <v-btn id="department-cancel" data-testid="department-cancel" text @click="closeDialog">
            {{ t('common.cancel') }}
          </v-btn>
          <v-btn
            color="primary"
            id="department-save"
            data-testid="department-save"
            :loading="saving"
            @click="saveDepartment"
          >
            {{ t('common.save') }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- Delete Confirmation Dialog -->
    <v-dialog v-model="deleteDialog" max-width="500px">
      <v-card>
        <v-card-title class="text-headline-small">
          {{ t('departmentManagement.confirmDelete') }}
        </v-card-title>

        <v-card-text>
          {{ t('departmentManagement.deleteWarning', { name: departmentToDelete?.name }) }}
        </v-card-text>

        <v-card-actions>
          <v-spacer />
          <v-btn text @click="deleteDialog = false">
            {{ t('common.cancel') }}
          </v-btn>
          <v-btn
            color="error"
            :loading="deleting"
            @click="deleteDepartment"
          >
            {{ t('common.delete') }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- Second Confirmation Dialog for Users Still Assigned -->
    <v-dialog v-model="usersAssignedDialog" max-width="600px">
      <v-card>
        <v-card-title class="text-headline-small">
          {{ t('departmentManagement.usersStillAssigned') }}
        </v-card-title>

        <v-card-text>
          <p>{{ t('departmentManagement.usersAssignedMessage') }}</p>
          <p class="mt-2">
            <router-link to="/admin/users" @click="usersAssignedDialog = false">
              {{ t('departmentManagement.goToUserManagement') }}
            </router-link>
          </p>
        </v-card-text>

        <v-card-actions>
          <v-spacer />
          <v-btn text @click="usersAssignedDialog = false">
            {{ t('common.close') }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-container>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useNotifierStore } from '@/stores/notifierStore'
import { formtemplateApi, userDepartmentApi } from '@/api.ts'
import type {
  CreateUserDepartmentRequest,
  GetFormTemplatesShortlist200ResponseResponseObjectInner as FormTemplateShortList,
  UpdateDepartmentByIdRequest,
  UserDepartment,
} from '@/api'

const { t } = useI18n()
const notifierStore = useNotifierStore()

const loading = ref(false)
const saving = ref(false)
const deleting = ref(false)
const dialog = ref(false)
const deleteDialog = ref(false)
const usersAssignedDialog = ref(false)
const loadingTemplateOptions = ref(false)
const formRef = ref()

const departments = ref<UserDepartment[]>([])
const formTemplates = ref<FormTemplateShortList[]>([])
const editedDepartment = ref<UserDepartment>({
  name: '',
  shortName: '',
  description: '',
  contactEmail: '',
  contactPhone: '',
  departmentType: 'department' as 'department' | 'center',
  center: undefined,
})
const editedIndex = ref(-1)
const departmentToDelete = ref<UserDepartment | null>(null)
const centers = ref<UserDepartment[]>([])
const selectedTemplateIds = ref<string[]>([])

const departmentTypes = computed(() => [
  { value: 'department', title: t('departmentManagement.types.department') },
  { value: 'center', title: t('departmentManagement.types.center') },
])

const headers = computed(() => [
  { title: t('departmentManagement.fields.name'), key: 'name', sortable: true },
  { title: t('departmentManagement.fields.shortName'), key: 'shortName', sortable: true },
  { title: t('departmentManagement.fields.type'), key: 'departmentType', sortable: true },
  { title: t('departmentManagement.fields.description'), key: 'description', sortable: false },
  { title: t('departmentManagement.fields.contactEmail'), key: 'contactEmail', sortable: false },
  { title: t('departmentManagement.fields.contactPhone'), key: 'contactPhone', sortable: false },
  { title: t('common.actions'), key: 'actions', sortable: false, align: 'end' as const },
])

const dialogTitle = computed(() => {
  return editedIndex.value === -1
    ? t('departmentManagement.addDepartment')
    : t('departmentManagement.editDepartment')
})

const rules = {
  required: (v: string | number | boolean | null | undefined) => !!v || t('validation.required'),
  email: (v: string | null | undefined) => !v || /.+@.+\..+/.test(v) || t('validation.email'),
}

onMounted(() => {
  loadDepartments()
  loadTemplateOptions()
})

function getMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error)
}

function getAllTemplateIds() {
  return formTemplates.value
    .map(template => template.id)
    .filter((templateId): templateId is string => typeof templateId === 'string' && templateId.length > 0)
}

async function loadTemplateOptions(force = false) {
  if (loadingTemplateOptions.value) return
  if (!force && formTemplates.value.length > 0) return

  loadingTemplateOptions.value = true
  try {
    const response = await formtemplateApi.getFormTemplatesShortlist()
    formTemplates.value = response.responseObject || []
  } catch (error: unknown) {
    notifierStore.notify(getMessage(error) || t('departmentManagement.templateLoadError'), 'error')
  } finally {
    loadingTemplateOptions.value = false
  }
}

async function loadTemplateSelection(departmentId?: string) {
  await loadTemplateOptions()

  if (!departmentId) {
    selectedTemplateIds.value = getAllTemplateIds()
    return
  }

  try {
    const response = await formtemplateApi.getDepartmentMapping({ departmentId })
    selectedTemplateIds.value = response.responseObject?.formTemplateIds || []
  } catch {
    selectedTemplateIds.value = getAllTemplateIds()
  }
}

async function loadDepartments() {
  loading.value = true
  try {
    const response = await userDepartmentApi.getAllDepartments()
    if (response.success && response.responseObject) {
      departments.value = response.responseObject
      // Filter centers for the dropdown
      centers.value = response.responseObject.filter(d => d.departmentType === 'center')
    }
  } catch (error: unknown) {
    const message = getMessage(error)
    notifierStore.notify(message || t('departmentManagement.loadError'), 'error')
  } finally {
    loading.value = false
  }
}

async function openCreateDialog() {
  editedIndex.value = -1
  editedDepartment.value = {
    name: '',
    shortName: '',
    description: '',
    contactEmail: '',
    contactPhone: '',
    departmentType: 'department' as 'department' | 'center',
    center: undefined,
  }
  dialog.value = true
  await loadTemplateSelection()
}

async function openEditDialog(department: UserDepartment) {
  editedIndex.value = departments.value.findIndex(d => d.id === department.id)
  editedDepartment.value = { ...department }
  dialog.value = true
  await loadTemplateSelection(typeof department.id === 'string' ? department.id : undefined)
}

function closeDialog() {
  dialog.value = false
  editedIndex.value = -1
  selectedTemplateIds.value = []
  editedDepartment.value = {
    name: '',
    shortName: '',
    description: '',
    contactEmail: '',
    contactPhone: '',
    departmentType: 'department' as 'department' | 'center',
    center: undefined,
  }
}

async function saveDepartment() {
  if (!formRef.value?.validate()) return

  saving.value = true
  try {
    if (editedIndex.value === -1) {
      const createRequest: CreateUserDepartmentRequest = {
        ...editedDepartment.value,
        formTemplateIds: selectedTemplateIds.value,
      }

      // Create new department
      const response = await userDepartmentApi.createUserDepartment({
        createUserDepartmentRequest: createRequest
      })
      if (response.success) {
        notifierStore.notify(t('departmentManagement.createSuccess'), 'success')
        await loadDepartments()
        closeDialog()
      }
    } else {
      // Update existing department
      const id = editedDepartment.value.id!
      const updateRequest: UpdateDepartmentByIdRequest = {
        ...editedDepartment.value,
        formTemplateIds: selectedTemplateIds.value,
      }

      const response = await userDepartmentApi.updateDepartmentById({
        id,
        updateDepartmentByIdRequest: updateRequest
      })
      if (response.success) {
        notifierStore.notify(t('departmentManagement.updateSuccess'), 'success')
        await loadDepartments()
        closeDialog()
      }
    }
  } catch (error: unknown) {
    const message = getMessage(error)
    notifierStore.notify(message || t('departmentManagement.deleteError'), 'error')
    notifierStore.notify(message || t('departmentManagement.saveError'), 'error')
  } finally {
    saving.value = false
  }
}

function confirmDelete(department: UserDepartment) {
  departmentToDelete.value = department
  deleteDialog.value = true
}

async function deleteDepartment() {
  if (!departmentToDelete.value?.id) return

  deleting.value = true
  try {
    const response = await userDepartmentApi.deleteDepartmentById({
      id: departmentToDelete.value.id
    })
    if (response.success) {
      notifierStore.notify(t('departmentManagement.deleteSuccess'), 'success')
      await loadDepartments()
      deleteDialog.value = false
      departmentToDelete.value = null
    }
  } catch (error: unknown) {
    deleteDialog.value = false
    
    // Check if error is due to users still assigned (409 Conflict)
    const message = getMessage(error)
    if (message?.includes('409') || message?.includes('still assigned')) {
      usersAssignedDialog.value = true
    } else {
      notifierStore.notify(message || t('departmentManagement.deleteError'), 'error')
    }
  } finally {
    deleting.value = false
  }
}
</script>
