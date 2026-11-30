<script setup lang="ts">
import { ref, watch, computed } from 'vue';
import type { ApiUserResponse as UserResponseType } from '@/types';
import type { ApiUserDepartment as UserDepartment } from '@/types';

const props = defineProps<{
  show: boolean;
  user: UserResponseType | null;
  departments?: UserDepartment[];
}>();

const emit = defineEmits<{
  'update:show': [value: boolean];
  'save': [user: UserResponseType];
}>();

const editedUser = ref<UserResponseType | null>(null);
const cloneUser = (user: UserResponseType) => {
  try {
    // Use structuredClone if available for deep clone
    if (typeof structuredClone === 'function') return structuredClone(user);
  } catch {
    // fallthrough to JSON clone
  }
  return JSON.parse(JSON.stringify(user));
};
const newPassword = ref('');
const confirmPassword = ref('');
const availableRoles = ['admin', 'doctor', 'mfa', 'kiosk', 'developer'];

const departmentOptions = computed(() => {
  return (props.departments || [])
    .filter(dept => dept.departmentType !== 'center') // Only show departments, not centers
    .map(dept => ({
      title: dept.name,
      value: dept.id
    }));
});

const centerOptions = computed(() => {
  return (props.departments || [])
    .filter(dept => dept.departmentType === 'center') // Only show centers
    .map(dept => ({
      title: dept.name,
      value: dept.id
    }));
});

const passwordMismatch = computed(() => {
  return !!(newPassword.value && confirmPassword.value && newPassword.value !== confirmPassword.value);
});

watch(() => props.user, (newUser) => {
  if (newUser) {
    // deep clone to avoid mutating parent data
    editedUser.value = cloneUser(newUser);
    // Ensure department is always an array
    if (editedUser.value && !Array.isArray(editedUser.value.department)) {
      editedUser.value.department = editedUser.value.department ? [editedUser.value.department] : [];
    }
    // belongsToCenter should be a single string value or empty string
    if (editedUser.value) {
      if (Array.isArray(editedUser.value.belongsToCenter)) {
        editedUser.value.belongsToCenter = editedUser.value.belongsToCenter[0] || '';
      } else if (!editedUser.value.belongsToCenter) {
        editedUser.value.belongsToCenter = '';
      }
    }
    newPassword.value = '';
    confirmPassword.value = '';
  } else {
    editedUser.value = null;
    newPassword.value = '';
    confirmPassword.value = '';
  }
}, { immediate: true });

const close = () => {
  emit('update:show', false);
};

const save = () => {
  if (editedUser.value) {
    // Validate passwords match if password is being set
    if (newPassword.value && newPassword.value !== confirmPassword.value) {
      return;
    }
    // If password is provided, include it in the update
    const userToSave: UserResponseType & { password?: string } = { ...editedUser.value };
    if (newPassword.value) {
      userToSave.password = newPassword.value;
    }
    console.debug('EditUserDialog.save: emitting save for', userToSave?.username, userToSave);
    emit('save', userToSave);
    close();
  }
};
</script>

<template>
  <v-dialog :model-value="show" max-width="600" @update:model-value="emit('update:show', $event)">
    <v-card v-if="editedUser" id="edit-user-dialog" data-testid="edit-user-dialog">
      <v-card-title id="edit-user-dialog-title" class="py-3 d-flex justify-space-between align-center">
        <span class="text-headline-small">Edit User</span>
        <v-btn icon="mdi-close" size="small" variant="text" @click="close" />
      </v-card-title>

      <v-card-text class="pa-4 pt-0">
        <v-text-field
                      v-model="editedUser.username"
                      id="edit-user-username"
                      data-testid="edit-user-username"
                      label="Username"
                      required
                      density="compact"
                      variant="outlined"
                      class="mb-2" />

        <v-text-field
                      v-model="editedUser.name"
                      id="edit-user-name"
                      data-testid="edit-user-name"
                      label="Name"
                      required
                      density="compact"
                      variant="outlined"
                      class="mb-2" />

        <v-text-field
                      v-model="editedUser.email"
                       id="edit-user-email"
                       data-testid="edit-user-email"
                      label="Email"
                      type="email"
                      required
                      density="compact"
                      variant="outlined"
                      class="mb-2" />

        <v-select
                  v-model="editedUser.department"
                  id="edit-user-department"
                  data-testid="edit-user-department"
                  :items="departmentOptions"
                  label="Departments"
                  multiple
                  chips
                  closable-chips
                  item-title="title"
                  item-value="value"
                  required
                  density="compact"
                  variant="outlined"
                  class="mb-2" />

        <v-select
                  v-model="editedUser.belongsToCenter"
                  :items="centerOptions"
                  label="Center"
                  item-title="title"
                  item-value="value"
                  density="compact"
                  variant="outlined"
                  class="mb-2" />

        <v-select
                  v-model="editedUser.roles"
                  id="edit-user-roles"
                  data-testid="edit-user-roles"
                  :items="availableRoles"
                  label="Roles"
                  multiple
                  chips
                  closable-chips
                  required
                  density="compact"
                  variant="outlined"
                  class="mb-2" />

        <v-text-field
                      v-model="newPassword"
                      label="Reset Password (leave empty to keep current)"
                      type="password"
                      hint="Only fill if you want to reset the user's password"
                      persistent-hint
                      density="compact"
                      variant="outlined"
                      class="mb-2" />

        <v-text-field
                      v-if="newPassword"
                      v-model="confirmPassword"
                      label="Confirm Password"
                      type="password"
                      :error="passwordMismatch"
                      :error-messages="passwordMismatch ? 'Passwords do not match' : []"
                      density="compact"
                      variant="outlined" />
      </v-card-text>

      <v-card-actions class="px-4 pb-3">
        <v-spacer />
        <v-btn id="edit-user-cancel" data-testid="edit-user-cancel" color="grey" @click="close">
          Cancel
        </v-btn>
        <v-btn id="edit-user-save" data-testid="edit-user-save" color="primary" @click="save" :disabled="passwordMismatch">
          Save
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<style scoped></style>
