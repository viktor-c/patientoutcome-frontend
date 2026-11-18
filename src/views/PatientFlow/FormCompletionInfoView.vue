<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import NotificationPreferences from '@/components/NotificationPreferences.vue'

const route = useRoute()
const { t } = useI18n()

const caseAccessToken = computed(() => {
  const explicitCaseAccessToken = route.query.caseAccessToken
  if (typeof explicitCaseAccessToken === 'string' && explicitCaseAccessToken.length > 0) {
    return explicitCaseAccessToken
  }

  const value = route.query.externalCode
  return typeof value === 'string' && value.length > 0 ? value : null
})
</script>

<template>
  <v-container class="completion-info-container">
    <v-row class="justify-center mt-4 mt-md-12">
      <v-col cols="12" md="10" lg="8">
        <v-card class="pa-4 pa-sm-6 pa-md-8 completion-card">
          <!-- <v-alert type="success" variant="tonal" prominent class="mb-6">
            {{ t('completionInfo.thankyou') || 'Thank you for completing the form!' }}
          </v-alert> -->

          <!-- Success Icon and Title -->
          <div class="text-center mb-6 mb-md-8">
            <v-icon :size="$vuetify.display.smAndDown ? 60 : 80" color="success"
                    class="mb-3 mb-md-4">mdi-check-circle</v-icon>
            <h1 class="text-headline-small text-md-h4 font-weight-bold text-success">
              {{ t('completionInfo.title') || 'Form Submission Successful!' }}
            </h1>
          </div>

          <!-- Privacy Information Section -->
          <v-divider class="my-4 my-md-6"></v-divider>

          <div class="privacy-section">
            <h2 class="text-body-large text-md-h6 font-weight-bold mb-3 mb-md-4">
              {{ t('completionInfo.privacyTitle') || 'Your Privacy & Data Protection' }}
            </h2>

            <div class="privacy-content">
              <!-- Data Collection -->
              <div class="mb-4 mb-md-6">
                <h3 class="text-title-small text-md-subtitle-1 font-weight-semibold mb-2 text-primary">
                  {{ t('completionInfo.dataCollectionTitle') || 'What We Collect' }}
                </h3>
                <v-list class="transparent-list" density="compact">
                  <v-list-item class="px-0">
                    <v-list-item-title class="text-body-medium text-wrap">
                      {{ t('completionInfo.collectAnswers') || 'Only the answers you provide in this form' }}
                    </v-list-item-title>
                  </v-list-item>
                </v-list>
              </div>

              <!-- What We Do NOT Collect -->
              <div class="mb-4 mb-md-6">
                <h3 class="text-title-small text-md-subtitle-1 font-weight-semibold mb-2 text-error">
                  {{ t('completionInfo.noCollectionTitle') || 'What We Do NOT Collect' }}
                </h3>
                <v-list class="transparent-list" density="compact">
                  <v-list-item class="px-0">
                    <template #prepend>
                      <v-icon color="error" size="small">mdi-close</v-icon>
                    </template>
                    <v-list-item-title class="text-body-medium text-wrap">
                      {{ t('completionInfo.noPersonalName') || 'Your name or personal identification' }}
                    </v-list-item-title>
                  </v-list-item>
                  <v-list-item class="px-0">
                    <template #prepend>
                      <v-icon color="error" size="small">mdi-close</v-icon>
                    </template>
                    <v-list-item-title class="text-body-medium text-wrap">
                      {{ t('completionInfo.noPhoneNumber') || 'Your phone number or contact details' }}
                    </v-list-item-title>
                  </v-list-item>
                  <v-list-item class="px-0">
                    <template #prepend>
                      <v-icon color="error" size="small">mdi-close</v-icon>
                    </template>
                    <v-list-item-title class="text-body-medium text-wrap">
                      {{ t('completionInfo.noIPAddress') || 'Your IP address or location data' }}
                    </v-list-item-title>
                  </v-list-item>
                  <v-list-item class="px-0">
                    <template #prepend>
                      <v-icon color="error" size="small">mdi-close</v-icon>
                    </template>
                    <v-list-item-title class="text-body-medium text-wrap">
                      {{ t('completionInfo.noBrowserData') || 'Browser cookies or tracking information' }}
                    </v-list-item-title>
                  </v-list-item>
                </v-list>
              </div>

              <!-- Anonymity -->
              <div class="mb-4 mb-md-6 pa-3 pa-md-4 bg-success-light rounded">
                <h3 class="text-title-small text-md-subtitle-1 font-weight-semibold mb-2 text-success">
                  {{ t('completionInfo.anonymityTitle') || 'Complete Anonymity' }}
                </h3>
                <p class="text-body-medium mb-0">
                  {{ t('completionInfo.anonymityDescription') ||
                    `Your responses are completely anonymous. We cannot trace this form back to you in any way.Your
                  data is safe and your privacy is fully protected.` }}
                </p>
              </div>

              <!-- Purpose Section -->
              <div class="mb-4 mb-md-6 pa-3 pa-md-4 bg-info-light rounded">
                <h3 class="text-title-small text-md-subtitle-1 font-weight-semibold mb-2 text-info">
                  {{ t('completionInfo.purposeTitle') || 'Why We Collect This Information' }}
                </h3>
                <p class="text-body-medium mb-0">
                  {{ t('completionInfo.purposeDescription') || `This information helps us understand patient outcomes
                  and improve healthcare services.Your feedback is invaluable and will be used only for medical research
                  and quality improvement purposes.` }}
                </p>
              </div>
            </div>
          </div>

          <NotificationPreferences v-if="caseAccessToken" :case-access-token="caseAccessToken" />

          <!-- Close Message Section -->
          <v-divider class="my-4 my-md-6"></v-divider>

          <div class="text-center">
            <p class="text-body-large font-weight-semibold mb-2 text-success">
              {{ t('completionInfo.allDone') || '✓ All Done!' }}
            </p>
            <p class="text-body-medium text-grey">
              {{ t('completionInfo.closePageMessage') || 'You can now safely close this page.' }}
            </p>
          </div>
        </v-card>
      </v-col>
    </v-row>
  </v-container>
</template>

<style scoped>
.completion-info-container {
  background: linear-gradient(135deg, rgba(33, 150, 243, 0.05) 0%, rgba(76, 175, 80, 0.05) 100%);
  min-height: 100vh;
  display: flex;
  align-items: center;
  padding: 1rem;
}

@media (min-width: 600px) {
  .completion-info-container {
    padding: 2rem 1rem;
  }
}

.completion-card {
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.1);
  border-radius: 12px;
  border: 1px solid rgba(0, 0, 0, 0.05);
  overflow-wrap: break-word;
  word-wrap: break-word;
}

.completion-notification-card {
  max-width: 560px;
  margin-left: auto;
  margin-right: auto;
  background: rgba(255, 255, 255, 0.7);
}

.transparent-list {
  background-color: transparent;
}

.transparent-list :deep(.v-list-item) {
  padding-left: 0;
  padding-right: 0;
  min-height: auto;
}

.transparent-list :deep(.v-list-item__prepend) {
  margin-right: 8px;
}

@media (min-width: 600px) {
  .transparent-list :deep(.v-list-item__prepend) {
    margin-right: 12px;
  }
}

.transparent-list :deep(.v-list-item-title) {
  white-space: normal;
  line-height: 1.5;
}

.bg-success-light {
  background-color: rgba(76, 175, 80, 0.1);
}

.bg-info-light {
  background-color: rgba(33, 150, 243, 0.1);
}

.text-success {
  color: #4caf50;
}

.text-info {
  color: #2196f3;
}

h1,
h2,
h3 {
  overflow-wrap: break-word;
  word-wrap: break-word;
}

h3 {
  letter-spacing: 0.3px;
}

/* Ensure paragraphs wrap properly on mobile */
p {
  overflow-wrap: break-word;
  word-wrap: break-word;
}
</style>
