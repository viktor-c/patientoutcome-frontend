<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

const props = withDefaults(defineProps<{
  current: number
  total: number
  countdownSeconds?: number
}>(), {
  countdownSeconds: 15,
})

const emit = defineEmits<{
  continue: []
  timeout: []
}>()

const { t } = useI18n()
const remainingSeconds = ref(props.countdownSeconds)
let countdownTimer: number | null = null

const progressValue = computed(() => {
  if (props.countdownSeconds <= 0) return 0
  return ((props.countdownSeconds - remainingSeconds.value) / props.countdownSeconds) * 100
})

const countdownText = computed(() =>
  t('flow.nextFormCountdown', { seconds: remainingSeconds.value })
)

const stopCountdown = () => {
  if (countdownTimer !== null) {
    window.clearInterval(countdownTimer)
    countdownTimer = null
  }
}

const handleContinue = () => {
  stopCountdown()
  emit('continue')
}

const startCountdown = () => {
  stopCountdown()
  remainingSeconds.value = props.countdownSeconds

  countdownTimer = window.setInterval(() => {
    remainingSeconds.value = Math.max(0, remainingSeconds.value - 1)

    if (remainingSeconds.value <= 0) {
      stopCountdown()
      emit('timeout')
    }
  }, 1000)
}

watch(() => props.countdownSeconds, () => {
  startCountdown()
})

onMounted(() => {
  startCountdown()
})

onUnmounted(() => {
  stopCountdown()
})
</script>

<template>
  <v-card class="pa-6 text-center celebration-card">
    <div class="celebration-fireworks" aria-hidden="true">🎉 ✨ 🎉</div>
    <h2 class="text-headline-small font-weight-bold mb-3 celebration-title">
      {{ t('flow.formProgressTitle', { current: props.current, total: props.total }) }}
    </h2>
    <p class="celebration-copy mb-2">
      {{ t('flow.formProgressDescription') }}
    </p>
    <p class="celebration-copy mb-4">
      {{ t('flow.formProgressEncouragement') }}
    </p>
    <p class="celebration-copy mb-4 text-medium-emphasis">
      {{ t('flow.formProgressNextLoad') }}
    </p>

    <div class="countdown-panel mb-5">
      <div class="countdown-label text-body-medium text-medium-emphasis mb-2">
        {{ countdownText }}
      </div>
      <v-progress-linear
                         :model-value="progressValue"
                         color="success"
                         height="8"
                         rounded />
    </div>

    <v-btn color="primary" variant="elevated" size="large" @click="handleContinue">
      {{ t('flow.loadNextFormNow') }}
    </v-btn>
  </v-card>
</template>

<style scoped>
.celebration-card {
  max-width: 720px;
  margin: 0 auto;
}

.celebration-fireworks {
  font-size: clamp(2rem, 6vw, 3rem);
  line-height: 1.2;
  margin-bottom: 0.75rem;
}

.celebration-title {
  font-size: clamp(1.35rem, 3vw, 1.8rem);
  line-height: 1.3;
}

.celebration-copy {
  font-size: clamp(1rem, 2vw, 1.12rem);
  line-height: 1.5;
  margin-bottom: 0.5rem;
}

.countdown-panel {
  max-width: 420px;
  margin: 0 auto;
}

.countdown-label {
  font-size: 0.95rem;
}
</style>
