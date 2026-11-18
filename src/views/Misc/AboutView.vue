<template>
  <v-container class="about-container" max-width="800">
    <v-card class="pa-6">
      <v-card-title class="text-headline-large text-center mb-4">
        <v-icon class="mr-2" size="large">mdi-information-outline</v-icon>
        {{ t('about.title') }}
      </v-card-title>

      <v-card-subtitle class="text-center mb-6 text-body-large">
        {{ t('about.subtitle') }}
      </v-card-subtitle>

      <v-card-text>
        <!-- Description -->
        <v-alert type="info" variant="tonal" class="mb-6">
          <p class="mb-0">{{ t('about.description') }}</p>
        </v-alert>

        <!-- Technologies Section -->
        <h3 class="text-title-large mb-4">
          <v-icon class="mr-2">mdi-code-tags</v-icon>
          {{ t('about.technologies.title') }}
        </h3>

        <v-row class="mb-6">
          <!-- Frontend -->
          <v-col cols="12" md="6">
            <v-card variant="outlined" class="h-100">
              <v-card-title class="text-body-large">
                <v-icon class="mr-2" color="green">mdi-vuejs</v-icon>
                {{ t('about.technologies.frontend') }}
              </v-card-title>
              <v-card-text>
                <v-list density="compact" class="bg-transparent">
                  <v-list-item href="https://vuejs.org/" target="_blank">
                    <template #prepend><v-icon size="small">mdi-check</v-icon></template>
                    Vue.js 3 (Composition API)
                    <template #append><v-icon size="x-small">mdi-open-in-new</v-icon></template>
                  </v-list-item>
                  <v-list-item href="https://vuetifyjs.com/" target="_blank">
                    <template #prepend><v-icon size="small">mdi-check</v-icon></template>
                    Vuetify 3 (Material Design)
                    <template #append><v-icon size="x-small">mdi-open-in-new</v-icon></template>
                  </v-list-item>
                  <v-list-item href="https://www.typescriptlang.org/" target="_blank">
                    <template #prepend><v-icon size="small">mdi-check</v-icon></template>
                    TypeScript
                    <template #append><v-icon size="x-small">mdi-open-in-new</v-icon></template>
                  </v-list-item>
                  <v-list-item href="https://pinia.vuejs.org/" target="_blank">
                    <template #prepend><v-icon size="small">mdi-check</v-icon></template>
                    Pinia (State Management)
                    <template #append><v-icon size="x-small">mdi-open-in-new</v-icon></template>
                  </v-list-item>
                  <v-list-item href="https://vue-i18n.intlify.dev/" target="_blank">
                    <template #prepend><v-icon size="small">mdi-check</v-icon></template>
                    Vue I18n (Internationalization)
                    <template #append><v-icon size="x-small">mdi-open-in-new</v-icon></template>
                  </v-list-item>
                  <v-list-item href="https://www.chartjs.org/" target="_blank">
                    <template #prepend><v-icon size="small">mdi-check</v-icon></template>
                    Chart.js (Data Visualization)
                    <template #append><v-icon size="x-small">mdi-open-in-new</v-icon></template>
                  </v-list-item>
                </v-list>
              </v-card-text>
            </v-card>
          </v-col>

          <!-- Backend -->
          <v-col cols="12" md="6">
            <v-card variant="outlined" class="h-100">
              <v-card-title class="text-body-large">
                <v-icon class="mr-2" color="green">mdi-nodejs</v-icon>
                {{ t('about.technologies.backend') }}
              </v-card-title>
              <v-card-text>
                <v-list density="compact" class="bg-transparent">
                  <v-list-item href="https://nodejs.org/" target="_blank">
                    <template #prepend><v-icon size="small">mdi-check</v-icon></template>
                    Node.js / Express
                    <template #append><v-icon size="x-small">mdi-open-in-new</v-icon></template>
                  </v-list-item>
                  <v-list-item href="https://www.typescriptlang.org/" target="_blank">
                    <template #prepend><v-icon size="small">mdi-check</v-icon></template>
                    TypeScript
                    <template #append><v-icon size="x-small">mdi-open-in-new</v-icon></template>
                  </v-list-item>
                  <v-list-item href="https://www.mongodb.com/" target="_blank">
                    <template #prepend><v-icon size="small">mdi-check</v-icon></template>
                    MongoDB (Database)
                    <template #append><v-icon size="x-small">mdi-open-in-new</v-icon></template>
                  </v-list-item>
                  <v-list-item href="https://swagger.io/specification/" target="_blank">
                    <template #prepend><v-icon size="small">mdi-check</v-icon></template>
                    OpenAPI / Swagger
                    <template #append><v-icon size="x-small">mdi-open-in-new</v-icon></template>
                  </v-list-item>
                  <v-list-item href="https://zod.dev/" target="_blank">
                    <template #prepend><v-icon size="small">mdi-check</v-icon></template>
                    Zod (Schema Validation)
                    <template #append><v-icon size="x-small">mdi-open-in-new</v-icon></template>
                  </v-list-item>
                  <v-list-item href="https://www.docker.com/" target="_blank">
                    <template #prepend><v-icon size="small">mdi-check</v-icon></template>
                    Docker (Containerization)
                    <template #append><v-icon size="x-small">mdi-open-in-new</v-icon></template>
                  </v-list-item>
                </v-list>
              </v-card-text>
            </v-card>
          </v-col>
        </v-row>

        <!-- Links Section -->
        <h3 class="text-title-large mb-4">
          <v-icon class="mr-2">mdi-link-variant</v-icon>
          {{ t('about.links.title') }}
        </h3>

        <v-row class="mb-6">
          <v-col cols="12" sm="6" md="4">
            <v-btn
                   href="https://github.com/viktor-2021/patientoutcome-frontend"
                   target="_blank"
                   variant="outlined"
                   block
                   class="mb-2">
              <v-icon start>mdi-github</v-icon>
              {{ t('about.links.frontendRepo') }}
            </v-btn>
          </v-col>
          <v-col cols="12" sm="6" md="4">
            <v-btn
                   href="https://github.com/viktor-2021/patientoutcome-backend"
                   target="_blank"
                   variant="outlined"
                   block
                   class="mb-2">
              <v-icon start>mdi-github</v-icon>
              {{ t('about.links.backendRepo') }}
            </v-btn>
          </v-col>
          <v-col cols="12" sm="6" md="4">
            <v-btn
                   href="https://opensource.org/licenses/MIT"
                   target="_blank"
                   variant="outlined"
                   block
                   class="mb-2">
              <v-icon start>mdi-scale-balance</v-icon>
              {{ t('about.links.license') }}
            </v-btn>
          </v-col>
        </v-row>

        <!-- License Section -->
        <h3 class="text-title-large mb-4">
          <v-icon class="mr-2">mdi-license</v-icon>
          {{ t('about.license.title') }}
        </h3>

        <v-alert type="success" variant="tonal" class="mb-4">
          <p class="mb-2"><strong>MIT License</strong></p>
          <p class="text-body-medium mb-3">{{ t('about.license.description') }}</p>
          <p class="text-body-medium mb-0">{{ t('about.license.permissions') }}</p>
        </v-alert>

        <!-- Contribute Section -->
        <h3 class="text-title-large mb-4">
          <v-icon class="mr-2">mdi-hand-heart</v-icon>
          {{ t('about.contribute.title') }}
        </h3>

        <v-alert type="warning" variant="tonal" class="mb-4">
          <p class="text-body-medium mb-2">{{ t('about.contribute.description') }}</p>
          <p class="text-body-medium mb-3">{{ t('about.contribute.howToHelp') }}</p>
          <div class="d-flex flex-wrap gap-2">
            <v-btn
                   href="https://github.com/viktor-2021/patientoutcome-frontend/issues/new"
                   target="_blank"
                   variant="tonal"
                   color="warning"
                   size="small">
              <v-icon start>mdi-bug</v-icon>
              {{ t('about.contribute.reportIssue') }}
            </v-btn>
            <span class="align-self-center text-body-medium">{{ t('about.contribute.or') }}</span>
            <v-btn
                   :to="{ name: 'feedback' }"
                   variant="tonal"
                   color="primary"
                   size="small">
              <v-icon start>mdi-email-outline</v-icon>
              {{ t('about.contribute.contactUs') }}
            </v-btn>
          </div>
        </v-alert>

        <!-- Version Info -->
        <v-divider class="my-4"></v-divider>
        <div class="text-center text-body-small text-grey">
          <p class="mb-1">{{ t('about.version', { version: appVersion }) }}</p>
          <p class="mb-1">{{ t('about.frontendBuild', { version: appVersion, build: frontendBuildRef }) }}</p>
          <p class="mb-1">{{ t('about.backendBuild', { version: backendVersion, build: backendBuildRef }) }}</p>
          <p v-if="backendBuildIdLine" class="mb-1">{{ t('about.backendImage', { value: backendBuildIdLine }) }}</p>
          <p v-else class="mb-1">{{ t('about.backendImage', { value: 'unknown' }) }}</p>
          <p class="mb-0">{{ t('footer.copyright', { year: currentYear }) }}</p>
        </div>
      </v-card-text>
    </v-card>

    <div class="text-center mt-4">
      <router-link :to="{ name: 'Login' }" class="text-decoration-none">
        <v-icon class="mr-1">mdi-arrow-left</v-icon>
        {{ t('feedback.backToHome') }}
      </router-link>
    </div>
  </v-container>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import packageJson from '../../../package.json'
import { getBuildInfo } from '@/services/buildInfoService'

const { t } = useI18n()

const currentYear = new Date().getFullYear()
const appVersion = packageJson.version
const frontendBuildRef = ref('unknown')
const backendVersion = ref('unknown')
const backendBuildRef = ref('unknown')
const backendImageName = ref<string | null>(null)
const backendImageTag = ref<string | null>(null)
const backendImageDigest = ref<string | null>(null)

const fullDigest = (value: string | null): string | null => {
  if (!value) return null
  return value.startsWith('sha256:') ? value : `sha256:${value}`
}

const backendImageReference = computed(() => {
  if (!backendImageTag.value) return null
  const imageName = backendImageName.value || 'ghcr.io/viktor-c/patientoutcome-backend'
  return `${imageName}:${backendImageTag.value}`
})

const backendBuildIdLine = computed(() => {
  const parts: string[] = []
  if (backendImageReference.value) parts.push(backendImageReference.value)
  const digest = fullDigest(backendImageDigest.value)
  if (digest) parts.push(digest)
  return parts.length > 0 ? parts.join(' | ') : null
})

onMounted(() => {
  getBuildInfo().then((info) => {
    frontendBuildRef.value = info.frontendBuildRef
    backendVersion.value = info.backendVersion
    backendBuildRef.value = info.backendBuildRef
    backendImageName.value = info.backendImageName
    backendImageTag.value = info.backendImageTag
    backendImageDigest.value = info.backendImageDigest
  })
})
</script>

<style scoped>
.about-container {
  min-height: calc(100vh - 150px);
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding-top: 40px;
  padding-bottom: 40px;
}

.h-100 {
  height: 100%;
}

@media (max-width: 600px) {
  .about-container {
    padding: 16px;
  }
}

a {
  text-decoration: none;
  color: inherit;
}

a:hover {
  text-decoration: underline;
}
</style>
