<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

interface Props {
  title: string
  descriptionTitle?: string | null
  description?: string | null
  showStartButton?: boolean
  autoStartSeconds?: number
  actionLabel?: string | null
}

const props = withDefaults(defineProps<Props>(), {
  descriptionTitle: null,
  description: null,
  showStartButton: false,
  autoStartSeconds: 15,
  actionLabel: null,
})

const emit = defineEmits<{
  (e: 'start'): void
}>()

const { t } = useI18n()
const secondsLeft = ref(props.autoStartSeconds)
let countdownTimer: ReturnType<typeof setInterval> | null = null

const clearCountdown = () => {
  if (!countdownTimer) return
  clearInterval(countdownTimer)
  countdownTimer = null
}

const startNow = () => {
  clearCountdown()
  emit('start')
}

const startCountdown = () => {
  clearCountdown()
  secondsLeft.value = props.autoStartSeconds

  if (!props.showStartButton) return

  countdownTimer = setInterval(() => {
    if (secondsLeft.value <= 1) {
      startNow()
      return
    }
    secondsLeft.value -= 1
  }, 1000)
}

watch(() => props.showStartButton, () => {
  startCountdown()
}, { immediate: true })

watch(() => props.autoStartSeconds, () => {
  startCountdown()
})

onBeforeUnmount(() => {
  clearCountdown()
})
</script>

<template>
  <div class="form-intro-info">
    <h2 class="text-headline-small mb-4">{{ title }}</h2>
    <p v-if="description" class="text-body-large text-medium-emphasis mb-6">
      <template v-if="descriptionTitle">
        <strong>{{ descriptionTitle }}:</strong>
        {{ ` ${description}` }}
      </template>
      <template v-else>
        {{ description }}
      </template>
    </p>

    <div v-if="showStartButton" class="d-flex flex-column align-center ga-3">
      <v-btn color="primary" size="large" @click="startNow">
        {{ actionLabel || t('forms.intro.startButton') }}
      </v-btn>
      <p class="text-body-small text-medium-emphasis mb-0">
        {{ t('forms.intro.autoStartIn', { seconds: secondsLeft }) }}
      </p>
    </div>
  </div>
</template>

<style scoped>
.form-intro-info {
  width: 100%;
}
</style>
