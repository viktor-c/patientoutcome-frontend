<template>
  <v-container fluid class="pa-4">
    <v-card>
      <v-card-title class="d-flex align-center justify-space-between">
        <div class="d-flex align-center">
          <v-btn variant="text" color="primary" class="mr-3" @click="goToCaseDetails" :title="t('goBack')">
            <v-icon start>mdi-arrow-left</v-icon>
            {{ t('goBack') }}
          </v-btn>
          <span>📊 {{ t('statistics.title') }}</span>
        </div>
        <v-chip v-if="statistics" color="primary" variant="elevated">
          {{ statistics.totalConsultations }} {{ t('statistics.consultations') }}
        </v-chip>
      </v-card-title>

      <v-card-text>

        <!-- Reference Date Info -->
        <v-row v-if="statistics && ((statistics as any).surgeryDate || (statistics as any).caseCreatedAt)" class="mb-4">
          <v-col>
            <v-alert type="info" variant="tonal" density="compact">
              <template v-if="(statistics as any).surgeryDate">
                <v-icon start>mdi-hospital-box</v-icon>
                <strong>{{ t('statistics.surgeryDate') }}:</strong> {{ new Date((statistics as
                  any).surgeryDate).toLocaleDateString(currentLocale) }}
                <span class="ml-2 text-body-small">({{ t('statistics.timelineRelativeToSurgery') }})</span>
              </template>
              <template v-else-if="(statistics as any).caseCreatedAt">
                <v-icon start>mdi-folder-clock</v-icon>
                <strong>{{ t('statistics.caseCreatedAt') }}:</strong> {{ new Date((statistics as
                  any).caseCreatedAt).toLocaleDateString(currentLocale) }}
                <span class="ml-2 text-body-small">({{ t('statistics.timelineRelativeToCase') }})</span>
              </template>
            </v-alert>
          </v-col>
        </v-row>

        <!-- Timeline Mode Toggle -->
        <v-row class="mb-4">
          <v-col>
            <v-btn-toggle v-model="timelineMode" color="primary" mandatory>
              <v-btn value="realTime">
                <v-icon start>mdi-calendar-clock</v-icon>
                {{ t('statistics.timelineMode.realTime') }}
              </v-btn>
              <v-btn value="fixedInterval">
                <v-icon start>mdi-chart-timeline-variant</v-icon>
                {{ t('statistics.timelineMode.fixedInterval') }}
              </v-btn>
            </v-btn-toggle>
          </v-col>
        </v-row>

        <!-- Score Normalization Note -->
        <v-row class="mb-4">
          <v-col>
            <v-alert type="info" variant="tonal" density="compact">
              {{ t('statistics.normalizationNote') }}
            </v-alert>
          </v-col>
        </v-row>

        <!-- Loading State -->
        <v-row v-if="loading" class="justify-center">
          <v-col cols="auto">
            <v-progress-circular indeterminate color="primary" size="64"></v-progress-circular>
          </v-col>
        </v-row>

        <!-- Error State -->
        <v-alert v-if="error" type="error" variant="tonal" class="mb-4">
          {{ error }}
        </v-alert>

        <!-- Chart Display -->
        <v-row v-if="!loading && !error && chartData">
          <v-col cols="12" md="8" lg="6">
            <div class="chart-container">
              <Line :data="chartData" :options="chartOptions" />
            </div>
          </v-col>
          <v-col v-if="elsnerAggregatedPoints.length > 0" cols="12" md="4" lg="6">
            <v-card variant="outlined" class="elsner-chart-card">
              <v-card-title class="text-body-large font-weight-medium">
                {{ elsnerChartTitle }}
              </v-card-title>
              <v-card-text class="elsner-chart-card-body">
                <ElsnerFeedbackChart
                                     :points="elsnerAggregatedPoints"
                                     :show-trend-line="true"
                                     :interactive="false"
                                     :x-axis-label="elsnerXAxisLabel"
                                     :y-axis-label="elsnerYAxisLabel"
                                     :better-area-label="elsnerBetterLabel"
                                     :worse-area-label="elsnerWorseLabel"
                                     :x-max="elsnerXMax"
                                     :y-max="140" />
                <div class="d-flex flex-wrap gap-2 mt-2">
                  <v-chip color="primary" variant="tonal" size="small">
                    <v-icon start>mdi-dots-grid</v-icon>
                    {{ elsnerPointCountLabel }}: {{ elsnerPointCount }}
                  </v-chip>
                  <v-chip v-if="elsnerLatestWeek != null" color="primary" variant="tonal" size="small">
                    <v-icon start>mdi-calendar-clock</v-icon>
                    {{ elsnerLatestWeekLabel }}: {{ elsnerLatestWeek }}
                  </v-chip>
                </div>
              </v-card-text>
            </v-card>
          </v-col>
        </v-row>

        <!-- No Data State -->
        <v-row v-if="!loading && !error && !chartData">
          <v-col cols="12" class="text-center">
            <v-icon size="64" color="grey-lighten-1">mdi-chart-line-variant</v-icon>
            <p class="text-grey-darken-1 mt-2">{{ t('statistics.noData') }}</p>
          </v-col>
        </v-row>

        <!-- Legend -->
        <v-row v-if="chartData" class="mt-4">
          <v-col>
            <v-alert type="info" variant="tonal" density="compact" class="mb-3">
              <v-icon start>mdi-help-circle-outline</v-icon>
              {{ t('statistics.tooltipExplanation') }}
            </v-alert>

            <v-card variant="outlined">
              <v-card-text>
                <div class="d-flex flex-wrap gap-2">
                  <v-chip
                          :color="visibleSeries.aofas ? 'green' : 'grey'"
                          :variant="visibleSeries.aofas ? 'flat' : 'outlined'"
                          clickable
                          @click="toggleSeriesVisibility('aofas')"
                          class="cursor-pointer">
                    <v-icon start>mdi-chart-line</v-icon>
                    {{ aofasLabel }}
                    <v-icon end>{{ visibleSeries.aofas ? 'mdi-eye' : 'mdi-eye-off' }}</v-icon>
                  </v-chip>
                  <v-chip
                          :color="visibleSeries.efas ? 'blue' : 'grey'"
                          :variant="visibleSeries.efas ? 'flat' : 'outlined'"
                          clickable
                          @click="toggleSeriesVisibility('efas')"
                          class="cursor-pointer">
                    <v-icon start>mdi-chart-line</v-icon>
                    {{ efasLabel }}
                    <v-icon end>{{ visibleSeries.efas ? 'mdi-eye' : 'mdi-eye-off' }}</v-icon>
                  </v-chip>
                  <v-chip
                          :color="visibleSeries.moxfq ? 'purple' : 'grey'"
                          :variant="visibleSeries.moxfq ? 'flat' : 'outlined'"
                          clickable
                          @click="toggleSeriesVisibility('moxfq')"
                          class="cursor-pointer">
                    <v-icon start>mdi-chart-line</v-icon>
                    {{ moxfqLabel }}
                    <v-icon end>{{ visibleSeries.moxfq ? 'mdi-eye' : 'mdi-eye-off' }}</v-icon>
                  </v-chip>
                  <v-chip
                          :color="visibleSeries.vas ? 'orange' : 'grey'"
                          :variant="visibleSeries.vas ? 'flat' : 'outlined'"
                          clickable
                          @click="toggleSeriesVisibility('vas')"
                          class="cursor-pointer">
                    <v-icon start>mdi-chart-line</v-icon>
                    {{ vasLabel }}
                    <v-icon end>{{ visibleSeries.vas ? 'mdi-eye' : 'mdi-eye-off' }}</v-icon>
                  </v-chip>
                </div>
              </v-card-text>
            </v-card>
          </v-col>
        </v-row>
      </v-card-text>
    </v-card>
  </v-container>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { Line } from "vue-chartjs";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  type ChartData,
  type ChartOptions,
  TimeScale,
  type TooltipItem,
} from "chart.js";
import "chartjs-adapter-date-fns";
import zoomPlugin from "chartjs-plugin-zoom";
import annotationPlugin, { type AnnotationOptions } from "chartjs-plugin-annotation";
import { useNotifierStore } from "@/stores/notifierStore";
import { statisticsApi } from '@/api'
import ElsnerFeedbackChart from '@/components/forms/ElsnerFeedbackChart.vue'
import type {
  GetCaseStatistics200ResponseResponseObject as CaseStats,
  GetScoreData200ResponseResponseObject as ScoreData,
  GetScoreData200ResponseResponseObjectRealTimeInner as RealTimePoint,
  GetCaseStatistics200ResponseResponseObjectConsultationsInner as CaseConsultation,
  GetCaseStatistics200ResponseResponseObjectConsultationsInnerPromsInner as ConsultationProm,
} from '@/api'

// Extended type for statistics response that includes surgeries
type StatisticsWithSurgeries = CaseStats & {
  surgeries?: Array<{ surgeryDate: string; therapy?: string | null }>;
  surgeryDate?: string;
  caseCreatedAt?: string;
};

type ElsnerPoint = {
  week: number;
  expectation: number;
  date?: string;
};

// Register Chart.js components
ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  TimeScale,
  zoomPlugin,
  annotationPlugin
);

// Use generated model types from the OpenAPI client

const route = useRoute();
const router = useRouter();
const { t, locale } = useI18n();
const notifierStore = useNotifierStore();

// Computed locale string for date formatting
const currentLocale = computed(() => locale.value === 'de' ? 'de-DE' : 'en-US');

const caseId = computed(() => route.params.caseId as string);
const timelineMode = ref<"realTime" | "fixedInterval">("fixedInterval");
const loading = ref(false);
const error = ref<string | null>(null);
const statistics = ref<StatisticsWithSurgeries | null>(null);
const scoreData = ref<ScoreData | null>(null);

// Store actual acquisition dates for tooltip display
const acquisitionDates = ref<Date[]>([]);

// Store surgeries with their dates for annotation
const surgeries = ref<Array<{ date: string; therapy?: string | null }>>([]);

// Calculate time since surgery or case creation
const calculateTimeSinceReference = (consultationDate: Date, referenceDate: Date): string => {
  const diffMs = consultationDate.getTime() - referenceDate.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  const diffWeeks = Math.floor(diffDays / 7);
  const diffMonths = Math.floor(diffDays / 30);

  // Show months when more than 12 weeks (3 months)
  if (diffWeeks > 12) {
    return t('statistics.months', { count: diffMonths });
  } else {
    return t('statistics.weeks', { count: diffWeeks });
  }
};
// Mapping of formTemplateId -> category key. Replace the placeholder ids with your real template ids.
const TEMPLATE_ID_TO_CATEGORY: Record<string, "aofas" | "efas" | "moxfq" | "vas"> = {
  '67b4e612d0feb4ad99ae2e84': 'aofas',
  '67b4e612d0feb4ad99ae2e83': 'efas',
  '67b4e612d0feb4ad99ae2e85': 'moxfq',
  '67b4e612d0feb4ad99ae2e86': 'vas', // VAS template ID
};

const ELSNER_FEEDBACK_TEMPLATE_ID = '67b4e612d0feb4ad99ae2e8b';

const INVERTED_CATEGORIES: Record<"aofas" | "efas" | "moxfq" | "vas", boolean> = {
  aofas: false,
  efas: false,
  moxfq: true,
  vas: true,
};

const toChartScore = (category: "aofas" | "efas" | "moxfq" | "vas", normalizedScore: number | null): number | null => {
  if (normalizedScore == null) return null;

  const clamped = Math.max(0, Math.min(100, normalizedScore));
  return INVERTED_CATEGORIES[category] ? 100 - clamped : clamped;
};

const formatScoreForTooltip = (value: number | null | undefined): string => {
  if (value == null || Number.isNaN(value)) return t('common.notAvailable');
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
};

const getValidDate = (value: string | null | undefined): Date | null => {
  if (!value) return null;

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const getConsultationDate = (consultation: StatisticsConsultation): Date | null => {
  const consultationLevelDate = getValidDate(consultation.date ?? consultation.completedAt ?? null);
  if (consultationLevelDate) return consultationLevelDate;

  if (!consultation.proms || consultation.proms.length === 0) return null;

  const scoredPromDates = (consultation.proms as ConsultationProm[])
    .filter((prom) => prom.scoring && prom.scoring.totalScore != null)
    .map((prom) => {
      const completedAt = getValidDate((prom as PromWithTemplate).completedAt ?? null);
      return completedAt ?? getValidDate(prom.createdAt);
    })
    .filter((date): date is Date => date !== null)
    .sort((a, b) => a.getTime() - b.getTime());

  return scoredPromDates[0] ?? null;
};

const getPointScoresByCategory = (point: RealTimePoint & Record<string, unknown>, category: "aofas" | "efas" | "moxfq" | "vas") => {
  if (category === "aofas") {
    return {
      plotted: point.aofasScore as number | null | undefined,
      normalized: point.aofasNormalizedScore as number | null | undefined,
      raw: point.aofasRawScore as number | null | undefined,
    };
  }
  if (category === "efas") {
    return {
      plotted: point.efasScore as number | null | undefined,
      normalized: point.efasNormalizedScore as number | null | undefined,
      raw: point.efasRawScore as number | null | undefined,
    };
  }
  if (category === "moxfq") {
    return {
      plotted: point.moxfqScore as number | null | undefined,
      normalized: point.moxfqNormalizedScore as number | null | undefined,
      raw: point.moxfqRawScore as number | null | undefined,
    };
  }

  return {
    plotted: point.vasScore as number | null | undefined,
    normalized: point.vasNormalizedScore as number | null | undefined,
    raw: point.vasRawScore as number | null | undefined,
  };
};

// Labels for each category; these will be updated from prom titles when available
const aofasLabel = ref("AOFAS");
const efasLabel = ref("EFAS");
const moxfqLabel = ref("MOXFQ");
const vasLabel = ref("VAS");

// Track which series are visible in the chart
const visibleSeries = ref<Record<string, boolean>>({
  aofas: true,
  efas: true,
  moxfq: true,
  vas: true,
});

// Toggle series visibility
const toggleSeriesVisibility = (series: string) => {
  visibleSeries.value[series] = !visibleSeries.value[series];
};

// Navigate back to case landing
const goToCaseDetails = () => {
  if (caseId.value) {
    router.push({
      name: 'patientcaselanding',
      params: { caseId: caseId.value }
    })
  }
};

// Local helper type that extends the generated prom type with the new formTemplateId
type PromWithTemplate = ConsultationProm & {
  formTemplateId?: string | null;
};

type StatisticsConsultation = CaseConsultation & {
  date?: string | null;
  completedAt?: string | null;
  completionTimeSeconds?: number | null;
};

const parseElsnerPoints = (pointsJson: unknown): ElsnerPoint[] => {
  if (typeof pointsJson !== 'string' || pointsJson.trim().length === 0) return [];

  try {
    const parsed = JSON.parse(pointsJson);
    if (!Array.isArray(parsed)) return [];

    return parsed
      .map((entry) => {
        if (!entry || typeof entry !== 'object') return null;
        const candidate = entry as Record<string, unknown>;
        const week = Number(candidate.week);
        const expectation = Number(candidate.expectation);
        if (!Number.isFinite(week) || !Number.isFinite(expectation)) return null;

        return {
          week: Math.max(0, Math.round(week)),
          expectation: Math.max(0, Math.min(140, Math.round(expectation))),
        };
      })
      .filter((point): point is ElsnerPoint => point !== null);
  } catch {
    return [];
  }
};

const getElsnerPointsFromProm = (prom: PromWithTemplate): ElsnerPoint[] => {
  const scoringRawFormData = (prom.scoring?.rawFormData as Record<string, unknown> | null | undefined) ?? null;
  const elsnerSection =
    scoringRawFormData && typeof scoringRawFormData.elsnerFeedback === 'object'
      ? (scoringRawFormData.elsnerFeedback as Record<string, unknown>)
      : null;

  if (!elsnerSection) return [];

  const pointsFromJson = parseElsnerPoints(elsnerSection.pointsJson);
  if (pointsFromJson.length > 0) return pointsFromJson;

  const week = Number(elsnerSection.currentWeek);
  const expectation = Number(elsnerSection.selectedExpectation);
  if (!Number.isFinite(week) || !Number.isFinite(expectation)) return [];

  return [{
    week: Math.max(0, Math.round(week)),
    expectation: Math.max(0, Math.min(140, Math.round(expectation))),
  }];
};

const elsnerAggregatedPoints = computed<ElsnerPoint[]>(() => {
  const consultations = (statistics.value?.consultations as StatisticsConsultation[] | undefined) ?? [];
  if (consultations.length === 0) return [];

  const allPoints: ElsnerPoint[] = [];

  for (const consultation of consultations) {
    if (!consultation.proms || !Array.isArray(consultation.proms)) continue;

    const consultationDate = getConsultationDate(consultation as StatisticsConsultation);

    for (const promRaw of consultation.proms as ConsultationProm[]) {
      const prom = promRaw as PromWithTemplate;
      if (!prom.formTemplateId || String(prom.formTemplateId) !== ELSNER_FEEDBACK_TEMPLATE_ID) continue;

      const points = getElsnerPointsFromProm(prom);
      if (consultationDate) {
        points.forEach((p) => { p.date = consultationDate.toISOString(); });
      }
      allPoints.push(...points);
    }
  }

  const uniquePoints = new Map<string, ElsnerPoint>();
  allPoints.forEach((point) => {
    const key = `${point.week}-${point.expectation}`;
    if (!uniquePoints.has(key)) {
      uniquePoints.set(key, point);
    }
  });

  return [...uniquePoints.values()].sort((left, right) => {
    if (left.week !== right.week) return left.week - right.week;
    return left.expectation - right.expectation;
  });
});

const elsnerXMax = computed(() => {
  const maxWeek = elsnerAggregatedPoints.value.reduce((max, point) => Math.max(max, point.week), 0);
  return Math.max(12, maxWeek) + 2;
});

const elsnerChartTitle = computed(() => (locale.value === 'de' ? 'Elsner Feedback Verlauf' : 'Elsner Feedback Trend'));
const elsnerXAxisLabel = computed(() => (locale.value === 'de' ? 'Wochen postoperativ' : 'Weeks postoperative'));
const elsnerYAxisLabel = computed(() => (locale.value === 'de' ? 'Patientenerwartung' : 'Patient expectation'));
const elsnerBetterLabel = computed(() => (locale.value === 'de' ? 'besser' : 'better'));
const elsnerWorseLabel = computed(() => (locale.value === 'de' ? 'schlechter' : 'worse'));
const elsnerPointCount = computed(() => elsnerAggregatedPoints.value.length);
const elsnerLatestWeek = computed(() => {
  if (elsnerAggregatedPoints.value.length === 0) return null;
  return elsnerAggregatedPoints.value.reduce((max, point) => Math.max(max, point.week), 0);
});
const elsnerPointCountLabel = computed(() => (locale.value === 'de' ? 'Punkte' : 'Points'));
const elsnerLatestWeekLabel = computed(() => (locale.value === 'de' ? 'Letzte Woche' : 'Latest week'));

// Convert consultations returned by getCaseStatistics into the score-data shape
const computeScoreDataFromConsultations = (consultations: StatisticsConsultation[] | undefined) => {
  if (!consultations || consultations.length === 0) return null;

  const realTime: RealTimePoint[] = [];
  const fixedInterval: RealTimePoint[] = [];
  const dates: Date[] = [];

  // Create a mixed list of consultations and surgeries, sorted by date
  const mixedItems: Array<{
    type: 'consultation' | 'surgery';
    data: CaseConsultation | { date: string; therapy?: string | null };
    date: Date
  }> = [];

  // Add consultations
  consultations.forEach((consultation) => {
    const consultationDate = getConsultationDate(consultation);

    // Include only consultations with at least one scored form and a valid date
    if (!consultationDate) {
      return;
    }

    mixedItems.push({
      type: 'consultation',
      data: consultation,
      date: consultationDate
    });
  });

  // Add surgeries
  surgeries.value.forEach((surgery) => {
    if (surgery.date) {
      mixedItems.push({
        type: 'surgery',
        data: surgery,
        date: new Date(surgery.date)
      });
    }
  });

  // Sort by date
  mixedItems.sort((a, b) => a.date.getTime() - b.date.getTime());

  let realTimeIdx = 0;
  let fixedIntervalIdx = 0;

  mixedItems.forEach((item) => {
    if (item.type === 'surgery') {
      // For fixed interval, add a blank point for the surgery space
      (fixedInterval as unknown as Array<Record<string, unknown>>).push({
        date: item.date.toISOString(),
        dateIndex: fixedIntervalIdx++,
        aofasScore: null,
        efasScore: null,
        moxfqScore: null,
        vasScore: null,
        isSurgery: true,
        surgeryTherapy: (item.data as { date: string; therapy?: string | null }).therapy,
      });
    } else {
      // It's a consultation
      const consultation = item.data as CaseConsultation;
      const dateStr = item.date.toISOString();
      dates.push(item.date);

      let aofasScore: number | null = null;
      let efasScore: number | null = null;
      let moxfqScore: number | null = null;
      let vasScore: number | null = null;
      let aofasNormalizedScore: number | null = null;
      let efasNormalizedScore: number | null = null;
      let moxfqNormalizedScore: number | null = null;
      let vasNormalizedScore: number | null = null;
      let aofasRawScore: number | null = null;
      let efasRawScore: number | null = null;
      let moxfqRawScore: number | null = null;
      let vasRawScore: number | null = null;

      // Iterate prom entries and assign scores into categories using formTemplateId mapping
      if (consultation.proms && Array.isArray(consultation.proms)) {
        for (const promRaw of consultation.proms as ConsultationProm[]) {
          const prom = promRaw as PromWithTemplate;
          // Skip proms that have no scoring or no total score
          const hasTotal = !!prom.scoring && prom.scoring.totalScore != null;
          if (!hasTotal) continue;

          const tplId = prom.formTemplateId ? String(prom.formTemplateId) : null;
          const normalizedScore = prom.scoring?.totalScore?.normalizedScore ?? null;
          const rawScore = prom.scoring?.totalScore?.rawScore ?? null;

          if (tplId && TEMPLATE_ID_TO_CATEGORY[tplId]) {
            const cat = TEMPLATE_ID_TO_CATEGORY[tplId];
            // update label from prom title if provided (only if the prom has a score)
            if (prom.title) {
              if (cat === "aofas") aofasLabel.value = prom.title;
              if (cat === "efas") efasLabel.value = prom.title;
              if (cat === "moxfq") moxfqLabel.value = prom.title;
              if (cat === "vas") vasLabel.value = prom.title;
            }

            if (cat === "aofas" && normalizedScore != null) aofasScore = toChartScore("aofas", normalizedScore);
            if (cat === "efas" && normalizedScore != null) efasScore = toChartScore("efas", normalizedScore);
            if (cat === "moxfq" && normalizedScore != null) moxfqScore = toChartScore("moxfq", normalizedScore);
            if (cat === "vas" && normalizedScore != null) vasScore = toChartScore("vas", normalizedScore);

            if (cat === "aofas") {
              aofasNormalizedScore = normalizedScore;
              aofasRawScore = rawScore;
            }
            if (cat === "efas") {
              efasNormalizedScore = normalizedScore;
              efasRawScore = rawScore;
            }
            if (cat === "moxfq") {
              moxfqNormalizedScore = normalizedScore;
              moxfqRawScore = rawScore;
            }
            if (cat === "vas") {
              vasNormalizedScore = normalizedScore;
              vasRawScore = rawScore;
            }
          }
        }
      }

      // Check if any prom is VAS (pain scale)
      if (consultation.proms && Array.isArray(consultation.proms)) {
        for (const promRaw of consultation.proms as ConsultationProm[]) {
          const prom = promRaw as PromWithTemplate;
          const hasTotal = !!prom.scoring && prom.scoring.totalScore != null;
          if (!hasTotal) continue;

          // Check if this is a VAS form (pain scale) by looking at title or structure
          if (prom.scoring?.totalScore?.normalizedScore !== undefined) {
            const score = prom.scoring.totalScore.normalizedScore ?? null;
            const rawScore = prom.scoring.totalScore.rawScore ?? null;
            // VAS has a specific structure, check if rawData contains painScale
            const rawData = (prom.scoring?.rawFormData as Record<string, unknown>) ?? {};
            if ((rawData as Record<string, unknown>)?.painScale !== undefined) {
              vasScore = toChartScore("vas", score);
              vasNormalizedScore = score;
              vasRawScore = rawScore;
            }
          }
        }
      }

      (realTime as unknown as Array<Record<string, unknown>>).push({
        date: dateStr,
        dateIndex: realTimeIdx++,
        aofasScore,
        efasScore,
        moxfqScore,
        vasScore,
        aofasNormalizedScore,
        efasNormalizedScore,
        moxfqNormalizedScore,
        vasNormalizedScore,
        aofasRawScore,
        efasRawScore,
        moxfqRawScore,
        vasRawScore,
      });

      (fixedInterval as unknown as Array<Record<string, unknown>>).push({
        date: dateStr,
        dateIndex: fixedIntervalIdx++,
        aofasScore,
        efasScore,
        moxfqScore,
        vasScore,
        aofasNormalizedScore,
        efasNormalizedScore,
        moxfqNormalizedScore,
        vasNormalizedScore,
        aofasRawScore,
        efasRawScore,
        moxfqRawScore,
        vasRawScore,
      });
    }
  });

  // Store the acquisition dates for tooltip display
  acquisitionDates.value = dates;

  return { realTime, fixedInterval } as ScoreData;
};

// Fetch statistics data using generated API client
const fetchStatistics = async () => {
  loading.value = true;
  error.value = null;

  try {
    const resp = await statisticsApi.getCaseStatistics({ caseId: caseId.value });
    // API wraps the payload in a response object
    statistics.value = (resp.responseObject as StatisticsWithSurgeries) ?? null;

    // Extract surgeries from statistics if available
    if (statistics.value && statistics.value.surgeries) {
      surgeries.value = statistics.value.surgeries.map(s => ({
        date: s.surgeryDate || '',
        therapy: s.therapy ?? null,
      }));
      console.debug('Extracted surgeries for annotations:', surgeries.value);
    }
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err);
    notifierStore.error(error.value);
  } finally {
    loading.value = false;
  }
};

// Compute chart data based on timeline mode
const chartData = computed<ChartData<"line"> | null>(() => {
  if (!scoreData.value) return null;

  const data = timelineMode.value === "realTime"
    ? scoreData.value.realTime
    : scoreData.value.fixedInterval;

  if (!data || data.length === 0) return null;

  // For realTime mode, we use {x, y} format for proper time scale
  // For fixedInterval mode, we use simple labels
  const isRealTime = timelineMode.value === "realTime";

  let consultationNumber = 0;
  const labels = isRealTime
    ? [] // Not used for time scale with {x, y} data
    : data.map((point) => {
      const p = point as RealTimePoint & Record<string, unknown>;
      const dateStr = p.date as string | undefined;
      const dateLabel = dateStr
        ? new Date(dateStr).toLocaleDateString(currentLocale.value, { day: '2-digit', month: 'short', year: 'numeric' })
        : '';
      if (p.isSurgery) {
        return dateLabel
          ? [String(t('statistics.surgery')), dateLabel]
          : String(t('statistics.surgery'));
      }
      consultationNumber++;
      return dateLabel
        ? [String(t('statistics.visit', { number: consultationNumber })), dateLabel]
        : String(t('statistics.visit', { number: consultationNumber }));
    });

  const datasets = [];

  if (visibleSeries.value.aofas) {
    datasets.push({
      label: aofasLabel.value,
      categoryKey: "aofas",
      data: isRealTime
        ? data.map(point => ({
          x: new Date(point.date ?? 0).getTime(),
          y: point.aofasScore
        }))
        : data.map(point => point.aofasScore),
      borderColor: "rgb(76, 175, 80)",
      backgroundColor: "rgba(76, 175, 80, 0.1)",
      tension: 0.1,
      spanGaps: true,
    });
  }

  if (visibleSeries.value.efas) {
    datasets.push({
      label: efasLabel.value,
      categoryKey: "efas",
      data: isRealTime
        ? data.map(point => ({
          x: new Date(point.date ?? 0).getTime(),
          y: point.efasScore
        }))
        : data.map(point => point.efasScore),
      borderColor: "rgb(33, 150, 243)",
      backgroundColor: "rgba(33, 150, 243, 0.1)",
      tension: 0.1,
      spanGaps: true,
    });
  }

  if (visibleSeries.value.moxfq) {
    datasets.push({
      label: moxfqLabel.value,
      categoryKey: "moxfq",
      data: isRealTime
        ? data.map(point => ({
          x: new Date(point.date ?? 0).getTime(),
          y: point.moxfqScore
        }))
        : data.map(point => point.moxfqScore),
      borderColor: "rgb(156, 39, 176)",
      backgroundColor: "rgba(156, 39, 176, 0.1)",
      tension: 0.1,
      spanGaps: true,
    });
  }

  if (visibleSeries.value.vas) {
    datasets.push({
      label: vasLabel.value,
      categoryKey: "vas",
      data: isRealTime
        ? data.map(point => ({
          x: new Date(point.date ?? 0).getTime(),
          y: (point as Record<string, unknown>).vasScore as number | null
        }))
        : data.map(point => (point as Record<string, unknown>).vasScore as number | null),
      borderColor: "rgb(255, 152, 0)",
      backgroundColor: "rgba(255, 152, 0, 0.1)",
      tension: 0.1,
      spanGaps: true,
    });
  }

  return {
    labels,
    datasets,
  };
});

// Generate surgery annotations for both real-time and fixed-interval timelines
const generateSurgeryAnnotations = computed(() => {
  const annotations: Record<string, {
    type: 'line';
    xMin: number;
    xMax: number;
    borderColor: string;
    borderWidth: number;
    borderDash: number[];
    label: {
      display: boolean;
      content: string[];
      position: string;
      font: { size: number; weight: string };
      color: string;
      backgroundColor: string;
      padding: number;
      rotation?: number;
    };
  }> = {};

  if (surgeries.value.length === 0 || !scoreData.value) {
    return annotations;
  }

  const data = timelineMode.value === "realTime"
    ? scoreData.value.realTime
    : scoreData.value.fixedInterval;

  if (!data || data.length === 0) {
    return annotations;
  }

  // For realTime mode, use actual dates
  if (timelineMode.value === "realTime") {
    // Get the first consultation date to determine if surgery is at the beginning
    const firstConsultationDate = acquisitionDates.value[0];
    if (!firstConsultationDate) {
      return annotations;
    }

    // Process each surgery
    surgeries.value.forEach((surgery, idx) => {
      if (!surgery.date) return;

      const surgeryDate = new Date(surgery.date);

      // Skip annotation if surgery is at or before the first consultation date
      // (it's obvious and doesn't need annotation)
      // if (surgeryDate.getTime() <= firstConsultationDate.getTime()) {
      //   return;
      // }

      const annotationKey = `surgery_${idx}`;
      annotations[annotationKey] = {
        type: "line",
        xMin: surgeryDate.getTime(),
        xMax: surgeryDate.getTime(),
        borderColor: "rgb(200, 50, 50)",
        borderWidth: 2,
        borderDash: [5, 5],
        label: {
          display: true,
          content: [surgery.therapy || t('statistics.surgery')],
          position: "start",
          font: {
            size: 12,
            weight: "bold",
          },
          color: "rgb(200, 50, 50)",
          backgroundColor: "rgba(200, 50, 50, 0.1)",
          padding: 4,
          rotation: 90,
        },
      };
    });
  } else {
    // For fixedInterval mode, find surgery points in the data array
    data.forEach((point: RealTimePoint & { isSurgery?: boolean; surgeryTherapy?: string }, idx: number) => {
      if (point.isSurgery) {
        const annotationKey = `surgery_${idx}`;
        annotations[annotationKey] = {
          type: "line",
          xMin: idx,
          xMax: idx,
          borderColor: "rgb(200, 50, 50)",
          borderWidth: 2,
          borderDash: [5, 5],
          label: {
            display: true,
            content: [point.surgeryTherapy || t('statistics.surgery')],
            position: "start",
            font: {
              size: 12,
              weight: "bold",
            },
            color: "rgb(200, 50, 50)",
            backgroundColor: "rgba(200, 50, 50, 0.1)",
            padding: 4,
            rotation: 90,
          },
        };
      }
    });
  }

  return annotations;
});

// Chart options based on timeline mode
const chartOptions = computed(() => {
  const baseOptions: ChartOptions<"line"> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        display: true,
        position: "top",
      },
      title: {
        display: true,
        text: t('statistics.chartTitle'),
      },
      tooltip: {
        mode: "index" as const,
        intersect: false,
      },
      zoom: {
        pan: {
          enabled: true,
          mode: "xy",
        },
        zoom: {
          wheel: {
            enabled: true,
          },
          pinch: {
            enabled: true,
          },
          mode: "xy",
        },
      },
      annotation: {
        annotations: generateSurgeryAnnotations.value as Record<string, AnnotationOptions>,
      },
    },
    scales: {
      y: {
        beginAtZero: true,
        max: 100,
        title: {
          display: true,
          text: t('statistics.score'),
        },
      },
    },
  };

  if (timelineMode.value === "realTime") {

    const stats = statistics.value as StatisticsWithSurgeries | null;
    const realTimeData = scoreData.value?.realTime ?? [];

    // Calculate x-axis bounds
    const firstScoredConsultationDate = acquisitionDates.value.length > 0
      ? new Date(Math.min(...acquisitionDates.value.map(d => d.getTime())))
      : null;
    const surgeryDates = surgeries.value
      .map(s => s.date)
      .filter(Boolean)
      .map(date => new Date(date).getTime())
      .filter(timestamp => !Number.isNaN(timestamp));
    const earliestSurgeryDate = surgeryDates.length > 0
      ? new Date(Math.min(...surgeryDates))
      : null;

    const referenceDate = (stats?.surgeryDate ? new Date(stats.surgeryDate) : null)
      || (stats?.caseCreatedAt ? new Date(stats.caseCreatedAt) : null)
      || new Date();

    // Start the x-axis at most 3 months before the first consultation.
    // If the surgery is within that window it will be visible; otherwise it is
    // annotated off-screen rather than forcing a year-long empty gap.
    const threeMonthsBeforeFirst = firstScoredConsultationDate
      ? new Date(firstScoredConsultationDate.getTime() - 90 * 24 * 60 * 60 * 1000)
      : referenceDate;
    const xAxisStartDate = (earliestSurgeryDate && earliestSurgeryDate >= threeMonthsBeforeFirst)
      ? earliestSurgeryDate
      : threeMonthsBeforeFirst;

    const isSurgeryReference = !!stats?.surgeryDate;

    // BUG FIX (gffc branch): Use last consultation date instead of current date
    // This allows the chart to show future consultation dates in the gffc branch
    // TODO: Remove this change when merging to main branch - revert to: const now = new Date();
    const lastConsultationDate = acquisitionDates.value.length > 0
      ? new Date(Math.max(...acquisitionDates.value.map(d => d.getTime())))
      : new Date();
    // BUG FIX END

    return {
      ...baseOptions,
      plugins: {
        ...baseOptions.plugins,
        tooltip: {
          mode: "index" as const,
          intersect: false,
          callbacks: {
            title: (context: TooltipItem<"line">[]) => {
              if (context.length === 0) return "";
              const dataIndex = context[0].dataIndex;
              const date = acquisitionDates.value[dataIndex];
              if (date && referenceDate) {
                const timeSince = calculateTimeSinceReference(date, referenceDate);
                const afterText = t('statistics.after');
                const referenceText = isSurgeryReference ? t('statistics.surgery') : t('statistics.caseCreation');
                return `${date.toLocaleDateString(currentLocale.value)} ${date.toLocaleTimeString(currentLocale.value, { hour: '2-digit', minute: '2-digit' })} (${timeSince} ${afterText} ${referenceText})`;
              }
              return date
                ? `${date.toLocaleDateString(currentLocale.value)} ${date.toLocaleTimeString(currentLocale.value, { hour: '2-digit', minute: '2-digit' })}`
                : '';
            },
            label: (context: TooltipItem<"line">) => {
              const point = realTimeData[context.dataIndex] as RealTimePoint & Record<string, unknown>;
              const categoryKey = ((context.dataset as unknown) as { categoryKey?: "aofas" | "efas" | "moxfq" | "vas" }).categoryKey;
              if (!point || !categoryKey) {
                return `${context.dataset.label}: ${formatScoreForTooltip(context.parsed.y as number | null | undefined)}`;
              }

              const scores = getPointScoresByCategory(point, categoryKey);
              return `${context.dataset.label}: ${t('statistics.tooltipPlotted')}: ${formatScoreForTooltip(scores.plotted)} | ${t('statistics.tooltipNormalized')}: ${formatScoreForTooltip(scores.normalized)} | ${t('statistics.tooltipRaw')}: ${formatScoreForTooltip(scores.raw)}`;
            },
          },
        },
        annotation: {
          annotations: generateSurgeryAnnotations.value as Record<string, AnnotationOptions>,
        },
      },
      scales: {
        ...baseOptions.scales,
        x: {
          type: "time" as const,
          min: xAxisStartDate.getTime(),
          max: lastConsultationDate.getTime(), // BUG FIX (gffc): was now.getTime()
          time: {
            unit: "week" as const,
            displayFormats: {
              week: "dd MMM yyyy",
              day: "dd MMM yyyy",
              month: "MMM yyyy",
            },
          },
          title: {
            display: true,
            text: isSurgeryReference ? t('statistics.timeSinceSurgery') : t('statistics.timeSinceCase'),
          },
        },
      },
    };
  } else {
    const fixedIntervalData = scoreData.value?.fixedInterval ?? [];

    return {
      ...baseOptions,
      plugins: {
        ...baseOptions.plugins,
        tooltip: {
          mode: "index" as const,
          intersect: false,
          callbacks: {
            title: (context: TooltipItem<"line">[]) => {
              if (context.length === 0) return "";
              const dataIndex = context[0].dataIndex;
              const date = acquisitionDates.value[dataIndex];
              if (date) {
                return `${t('statistics.visitOn')} ${date.toLocaleDateString(currentLocale.value)} ${date.toLocaleTimeString(currentLocale.value, { hour: '2-digit', minute: '2-digit' })}`;
              }
              return t('statistics.visit', { number: dataIndex + 1 });
            },
            label: (context: TooltipItem<"line">) => {
              const point = fixedIntervalData[context.dataIndex] as RealTimePoint & Record<string, unknown>;
              const categoryKey = ((context.dataset as unknown) as { categoryKey?: "aofas" | "efas" | "moxfq" | "vas" }).categoryKey;
              if (!point || !categoryKey) {
                return `${context.dataset.label}: ${formatScoreForTooltip(context.parsed.y as number | null | undefined)}`;
              }

              const scores = getPointScoresByCategory(point, categoryKey);
              return `${context.dataset.label}: ${t('statistics.tooltipPlotted')}: ${formatScoreForTooltip(scores.plotted)} | ${t('statistics.tooltipNormalized')}: ${formatScoreForTooltip(scores.normalized)} | ${t('statistics.tooltipRaw')}: ${formatScoreForTooltip(scores.raw)}`;
            },
          },
        },
      },
      scales: {
        ...baseOptions.scales,
        x: {
          title: {
            display: true,
            text: t('statistics.visitNumber'),
          },
        },
      },
    };
  }
});

// Watch for timeline mode changes and refetch if needed
watch(timelineMode, () => {
  // Data already contains both modes, just trigger re-render via computed
});

// Fetch data on mount
onMounted(async () => {
  await fetchStatistics();
  // After statistics loaded, compute score data from consultations
  if (statistics.value) {
    scoreData.value = computeScoreDataFromConsultations(
      // cast to typed consultations array
      (statistics.value.consultations as CaseConsultation[]) ?? [],
    );
  }
});
</script>

<style scoped>
.gap-2 {
  gap: 0.5rem;
}

.gap-4 {
  gap: 1rem;
}

.cursor-pointer {
  cursor: pointer;
}

.chart-container {
  position: relative;
  width: 100%;
  min-height: 300px;
  height: 50vh;
  max-height: 500px;
}

.elsner-chart-card {
  height: 100%;
}

.elsner-chart-card-body {
  padding-top: 0;
}

@media (max-width: 600px) {
  .chart-container {
    min-height: 250px;
    height: 60vh;
    max-height: 400px;
  }
}
</style>
