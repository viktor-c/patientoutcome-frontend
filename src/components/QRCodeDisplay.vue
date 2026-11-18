<template>
  <v-dialog v-model="dialogOpen" max-width="400">
    <template v-slot:activator="{ props }">
      <slot name="activator" :props="props">
        <v-btn
               v-bind="props"
               color="primary"
               variant="text"
               size="small"
               :loading="loading"
               :title="t('qrCode.showQRCode')">
          <v-icon start>mdi-qrcode</v-icon>
        </v-btn>
      </slot>
    </template>

    <v-card>
      <v-card-title class="d-flex align-center justify-space-between">
        <span>{{ t('qrCode.title') }}</span>
        <v-btn icon variant="text" @click="dialogOpen = false">
          <v-icon>mdi-close</v-icon>
        </v-btn>
      </v-card-title>

      <v-card-text class="text-center">
        <div v-if="loading" class="py-8">
          <v-progress-circular indeterminate color="primary"></v-progress-circular>
        </div>
        <div v-else-if="qrCodeDataUrl" class="qr-container">
          <img :src="qrCodeDataUrl" :alt="t('qrCode.altText')" class="qr-image" />
          <div class="mt-4">
            <p class="text-body-medium text-medium-emphasis mb-2">{{ t('qrCode.instruction') }}</p>
            <v-text-field
                          :model-value="url"
                          readonly
                          density="compact"
                          variant="outlined"
                          hide-details
                          class="mb-2">
              <template v-slot:append-inner>
                <v-btn
                       icon
                       size="small"
                       variant="text"
                       @click="copyUrl">
                  <v-icon>mdi-content-copy</v-icon>
                </v-btn>
              </template>
            </v-text-field>
            <v-chip size="small" color="primary" variant="text">
              <v-icon start size="small">mdi-information</v-icon>
              {{ t('qrCode.scanInfo') }}
            </v-chip>
            <v-chip v-if="props.accessWindow" size="small" color="info" variant="tonal" class="ml-2">
              <v-icon start size="small">mdi-calendar-clock</v-icon>
              {{ getAccessWindowLabel() }}
            </v-chip>
            <v-chip v-if="props.expiresOn" size="small" color="warning" variant="tonal" class="ml-2">
              <v-icon start size="small">mdi-clock-alert-outline</v-icon>
              {{ t('qrCode.expiresAt', { date: formatDateForLocale(props.expiresOn) }) }}
            </v-chip>
          </div>
        </div>
        <div v-else>
          <v-alert type="error" variant="tonal">
            {{ t('qrCode.errorGenerating') }}
          </v-alert>
        </div>
      </v-card-text>

      <v-card-actions>
        <v-btn
               color="secondary"
               variant="outlined"
               @click="downloadPDF"
               :loading="generatingPDF"
               :disabled="!qrCodeDataUrl">
          <v-icon start>mdi-download</v-icon>
          {{ t('qrCode.downloadPDF') }}
        </v-btn>
        <v-spacer></v-spacer>
        <v-btn color="primary" @click="dialogOpen = false">
          {{ t('buttons.close') }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useNotifierStore } from '@/stores/notifierStore'
import { logger } from '@/services/logger'
import type { ConsultationAccessWindow } from '@/utils/consultationAccessWindow'
import { formatDateForLocale } from '@/utils/localeDateTime'

const { t } = useI18n()
const notifierStore = useNotifierStore()

interface Props {
  url: string
  size?: number
  title?: string
  subtitle?: string
  expiresOn?: string
  accessWindow?: ConsultationAccessWindow | null
  caseId?: string
  codeCreatedAt?: string
}

const props = withDefaults(defineProps<Props>(), {
  size: 75,
  title: '',
  subtitle: ''
})

const dialogOpen = ref(false)
const loading = ref(false)
const generatingPDF = ref(false)
const qrCodeDataUrl = ref<string | null>(null)

const getAccessWindowLabel = () => {
  if (!props.accessWindow) return ''
  return t('qrCode.accessWindowRange', {
    from: formatDateForLocale(props.accessWindow.activeFrom),
    until: formatDateForLocale(props.accessWindow.activeUntil),
  })
}

// Generate QR code when dialog opens
watch(dialogOpen, async (isOpen) => {
  if (isOpen && !qrCodeDataUrl.value) {
    await generateQRCode()
  }
})

const generateQRCode = async () => {
  loading.value = true
  try {
    const QRCode = await import('qrcode')
    qrCodeDataUrl.value = await QRCode.toDataURL(props.url, {
      width: props.size,
      margin: 2,
      color: {
        dark: '#000000',
        light: '#FFFFFF'
      }
    })
  } catch (error) {
    logger.error('Failed to generate QR code:', error)
    notifierStore.notify(t('qrCode.errorGenerating'), 'error')
  } finally {
    loading.value = false
  }
}

const copyUrl = () => {
  //INFO ! this only works over a https connection ! Local dev testing will fail
  navigator.clipboard.writeText(props.url).then(() => {
    notifierStore.notify(t('qrCode.urlCopied'), 'success')
  }).catch(() => {
    notifierStore.notify(t('qrCode.urlCopyFailed'), 'error')
  })
}

const downloadPDF = async () => {
  if (!qrCodeDataUrl.value) return

  generatingPDF.value = true
  try {
    // Dynamic import to reduce bundle size
    const { jsPDF } = await import('jspdf')

    // Create PDF document (DIN A5 size - half of A4)
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a5'
    })

    // Page dimensions
    const pageWidth = doc.internal.pageSize.getWidth()
    const pageHeight = doc.internal.pageSize.getHeight()

    // Title
    doc.setFontSize(16)
    doc.setFont('helvetica', 'bold')
    const title = props.title || t('qrCode.pdfTitle')
    doc.text(title, pageWidth / 2, 15, { align: 'center' })

    // Subtitle
    if (props.subtitle) {
      doc.setFontSize(10)
      doc.setFont('helvetica', 'normal')
      doc.text(props.subtitle, pageWidth / 2, 23, { align: 'center' })
    }

    // Instructions
    doc.setFontSize(11)
    doc.setFont('helvetica', 'bold')
    doc.text(t('qrCode.pdfInstructions'), pageWidth / 2, 32, { align: 'center' })

    // QR Code - centered and sized for A5
    const qrSize = 35 // mm (reduced for A5 page size)
    const qrX = (pageWidth - qrSize) / 2
    const qrY = 42
    doc.addImage(qrCodeDataUrl.value, 'PNG', qrX, qrY, qrSize, qrSize)

    // URL below QR code
    doc.setFontSize(9)
    doc.setFont('helvetica', 'normal')
    const urlY = qrY + qrSize + 8

    // Split URL if too long
    const maxWidth = pageWidth - 15
    const urlLines = doc.splitTextToSize(props.url, maxWidth)
    doc.text(urlLines, pageWidth / 2, urlY, { align: 'center' })

    // Expiry date (if set)
    let nextLineY = urlY + (urlLines.length * 4) + 4
    if (props.expiresOn) {
      doc.setFontSize(8)
      doc.setTextColor(180, 100, 0)
      doc.text(
        t('qrCode.expiresAt', { date: formatDateForLocale(props.expiresOn) }),
        pageWidth / 2,
        nextLineY,
        { align: 'center' }
      )
      doc.setTextColor(0, 0, 0)
      nextLineY += 5
    }

    if (props.accessWindow) {
      doc.setFontSize(8)
      doc.setTextColor(0, 90, 140)
      doc.text(getAccessWindowLabel(), pageWidth / 2, nextLineY, { align: 'center' })
      doc.setTextColor(0, 0, 0)
      nextLineY += 5
    }

    // Footer with generation time, code creation time and optional case ID.
    doc.setFontSize(7)
    doc.setTextColor(100, 100, 100)
    const generatedAt = formatDateForLocale(new Date())
    const codeCreatedAt = formatDateForLocale(props.codeCreatedAt)
    const caseInfo = props.caseId ? ` | Case ID: ${props.caseId}` : ''
    const footerText = `${t('qrCode.pdfGenerated')}: ${generatedAt} | ${t('common.createdAt')}: ${codeCreatedAt}${caseInfo}`
    doc.text(footerText, pageWidth / 2, pageHeight - 8, { align: 'center' })

    // Additional instructions at bottom
    doc.setFontSize(8)
    doc.setTextColor(0, 0, 0)
    const instructionLines = [
      t('qrCode.pdfScanInstruction'),
      t('qrCode.pdfAccessInstruction')
    ]
    let instructionY = nextLineY + 2
    instructionLines.forEach((line) => {
      if (instructionY < pageHeight - 10) {
        doc.text(line, pageWidth / 2, instructionY, { align: 'center' })
        instructionY += 5
      }
    })

    // Save PDF
    const filename = `patient-qr-code-${new Date().getTime()}.pdf`
    doc.save(filename)

    notifierStore.notify(t('qrCode.pdfDownloaded'), 'success')
  } catch (error) {
    logger.error('Failed to generate PDF:', error)
    notifierStore.notify(t('qrCode.pdfError'), 'error')
  } finally {
    generatingPDF.value = false
  }
}
</script>

<style scoped>
.qr-container {}

.qr-image {
  width: 8rem;
  height: auto;
  border: 2px solid #e0e0e0;
  border-radius: 8px;
  background: white;
}
</style>
