<template>
  <v-footer
    v-if="!shouldHideFooter"
    app
    height="44"
    class="app-footer"
    :class="{ 'footer-visible': isAtBottom }"
    color="primary"
    dark
  >
    <v-container fluid class="pa-0 px-4">
      <v-row class="align-center justify-space-between" no-gutters>
        <v-col cols="auto" md="4" class="text-start">
          <router-link :to="{ name: 'about' }" class="footer-copyright-link">
            <span class="d-none d-md-inline">{{ t('footer.copyright', { year: currentYear }) }}</span>
            <span class="d-md-none">© {{ currentYear }}</span>
          </router-link>
        </v-col>

        <v-col cols="auto" md="4" class="text-center">
          <div class="footer-links">
            <router-link :to="{ name: 'about' }" class="footer-link">
              <v-icon size="small" class="d-md-none">mdi-information-outline</v-icon>
              <span class="d-none d-md-inline">{{ t('footer.about') }}</span>
            </router-link>
            <span class="footer-separator">|</span>
            <router-link :to="{ name: 'feedback' }" class="footer-link">
              <v-icon size="small" class="mr-md-1">mdi-email-outline</v-icon>
              <span class="d-none d-md-inline">{{ t('footer.contact') }}</span>
            </router-link>
          </div>
        </v-col>

        <v-col cols="auto" md="4" class="text-end">
          <span class="footer-version">v{{ appVersion }} ({{ frontendBuildRef }})</span>
          <router-link :to="{ name: 'about' }" class="footer-version-link d-block">
            <span class="footer-version">API v{{ backendVersion }} ({{ backendBuildRef }})</span>
          </router-link>
          <span v-if="backendBuildIdLine" class="footer-version d-block">GHCR {{ backendBuildIdLine }}</span>
        </v-col>
      </v-row>
    </v-container>
  </v-footer>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { getBuildInfo } from '@/services/buildInfoService'

const { t } = useI18n()
const route = useRoute()

const currentYear = computed(() => new Date().getFullYear())

/******************************************************
 * Footer visibility and build info
 * Hide footer on certain routes, e.g., review form
 ******************************************************/
const shouldHideFooter = computed(() => route.name === 'reviewform' || route.name === 'showConsultationForms')

// You can read this from package.json or env variable if needed
const appVersion = computed(() => import.meta.env.VITE_APP_VERSION || '1.0.0')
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

// Track if user is at bottom of page
const isAtBottom = ref(false)

const checkScrollPosition = () => {
  const scrollTop = window.scrollY || document.documentElement.scrollTop
  const scrollHeight = document.documentElement.scrollHeight
  const clientHeight = document.documentElement.clientHeight

  // Show footer when within 100px of bottom or when page is not scrollable
  const threshold = 100
  isAtBottom.value = scrollHeight <= clientHeight || (scrollTop + clientHeight >= scrollHeight - threshold)
}

onMounted(() => {
  window.addEventListener('scroll', checkScrollPosition)
  window.addEventListener('resize', checkScrollPosition)
  // Check initial position
  checkScrollPosition()

  getBuildInfo().then((info) => {
    frontendBuildRef.value = info.frontendBuildRef
    backendVersion.value = info.backendVersion
    backendBuildRef.value = info.backendBuildRef
  backendImageName.value = info.backendImageName
  backendImageTag.value = info.backendImageTag
  backendImageDigest.value = info.backendImageDigest
  })
})

onUnmounted(() => {
  window.removeEventListener('scroll', checkScrollPosition)
  window.removeEventListener('resize', checkScrollPosition)
})
</script>

<style scoped>
.app-footer {
  padding: 4px 0;
  margin-top: auto;
  min-height: 44px;
  transform: translateY(100%);
  opacity: 0;
  transition: transform 0.3s ease, opacity 0.3s ease;
}

.app-footer.footer-visible {
  transform: translateY(0);
  opacity: 1;
}

.footer-copyright-link {
  font-size: 0.75rem;
  opacity: 0.9;
  color: rgba(255, 255, 255, 0.9);
  text-decoration: none;
  transition: opacity 0.15s;
}

.footer-copyright-link:hover {
  opacity: 1;
  text-decoration: underline;
}

.footer-links {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
}

.footer-link {
  color: rgba(255, 255, 255, 0.9);
  text-decoration: none;
  font-size: 0.75rem;
  display: inline-flex;
  align-items: center;
  transition: opacity 0.15s;
}

.footer-link:hover {
  opacity: 1;
  text-decoration: underline;
}

.footer-separator {
  opacity: 0.5;
}

.footer-version {
  font-size: 0.65rem;
  opacity: 0.75;
}

.footer-version-link {
  color: rgba(255, 255, 255, 0.9);
  text-decoration: none;
}

.footer-version-link:hover {
  opacity: 1;
  text-decoration: underline;
}

@media (max-width: 960px) {

  .footer-copyright,
  .footer-version {
    display: block;
    margin: 2px 0;
  }

  .gffc-logo {
    height: 28px;
  }
}

@media (max-width: 600px) {
  .footer-copyright-link {
    font-size: 0.7rem;
  }

  .footer-version {
    font-size: 0.55rem;
  }

  .footer-link {
    font-size: 0.65rem;
  }
}
</style>
