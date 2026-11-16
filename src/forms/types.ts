/**
 * Form Plugin System Type Definitions
 *
 * This file defines the interface for form plugins in the application.
 * Each form (MOXFQ, VISA-A, etc.) implements this plugin interface.
 */

import type { Component } from 'vue'
import type { PatientFormData, FormQuestions, ScoringData } from '@/types/backend/scoring'
import type { FormAnswerComment } from '@/types/backend/scoring'
import type { Ref } from 'vue'

/**
 * Base form data structure - flexible to accommodate different form types
 * This is now an alias for FormQuestions from the backend
 */
export type FormData = FormQuestions

/**
 * Combined form submission data including raw data, scoring, and completion status
 * This matches the backend PatientFormData structure
 */
export type FormSubmissionData = PatientFormData

/**
 * Translation structure for a form
 * Organized by locale, then by translation key
 */
export interface FormTranslations {
  [locale: string]: {
    [key: string]: string
  }
}

/**
 * Metadata about a form plugin
 */
export interface FormPluginMetadata {
  /** Unique identifier for the form (matches backend templateId) */
  id: string

  /** Display name of the form */
  name: string

  /** Brief description of what this form measures */
  description: string

  /** Version of the form (for tracking updates) */
  version: string

  /** List of supported locales */
  supportedLocales: string[]
}

/**
 * Props that every form component must accept
 */
export interface FormComponentProps {
  /** Current form data (v-model) */
  modelValue: FormData

  /** Whether the form is in read-only mode */
  readonly?: boolean

  /** Current locale for translations */
  locale?: string

  /** Optional contextual data supplied by the host view */
  context?: FormComponentContext

  /** Whether to suppress form-internal navigation UI */
  hideNavigation?: boolean

  /** Whether the patient is reviewing previously filled forms instead of completing a new form */
  isReviewMode?: boolean
}

export interface FormComponentContext {
  surgeryDate?: string | null
}

export interface QuestionLifecycleEvent {
  questionKey: string
  event: 'shown' | 'answered' | 'saved'
  timestamp?: string | Date
}

/**
 * Events that every form component must emit
 */
export interface FormComponentEvents {
  /** Emitted when form data changes (only when actual data has changed) */
  'update:modelValue': [value: FormSubmissionData]

  /** Emitted when form validation state changes */
  'validation-change': [isValid: boolean]

  /** Emitted when a question is shown/answered/saved */
  'question-lifecycle': [event: QuestionLifecycleEvent]

  /** Emitted when the user finishes filling the form (e.g. clicks Done in carousel) */
  'submit': []

  /** Emitted when the user wants to save and move to the previous form */
  'saveAndGoToPreviousForm': []

  /** Emitted when the user wants to save and move to the next form */
  'saveAndGoToNextForm': []
}

export interface FormCommentDraft {
  questionKey?: string | null
  questionLabel?: string | null
  content: string
}

export interface FormCommentContext {
  comments: Ref<FormAnswerComment[]>
  addComment: (draft: FormCommentDraft) => void
}

/**
 * Main plugin interface - every form must implement this
 */
export interface FormPlugin {
  /** Plugin metadata */
  metadata: FormPluginMetadata

  /** Vue component for rendering the form */
  component: Component

  /** Translations for all supported locales */
  translations: FormTranslations

  /**
   * Calculate scoring from form data
   * This logic should match the backend scoring calculation
   */
  calculateScore: (formData: FormData) => ScoringData

  /**
   * Validate form data
   * @returns true if data is valid, false otherwise
   */
  validateFormData: (formData: FormData) => boolean

  /**
   * Generate empty/initial form data structure
   */
  getInitialData: () => FormData

  /**
   * Optional: Generate mock data for testing
   */
  generateMockData?: () => FormData

  /**
   * Optional: JSON schema for data validation
   */
  schema?: Record<string, unknown>
}

/**
 * Form plugin registry entry
 */
export interface FormPluginRegistryEntry {
  plugin: FormPlugin
  /** When the plugin was registered */
  registeredAt: Date
}

/**
 * Form plugin registry
 */
export type FormPluginRegistry = Map<string, FormPluginRegistryEntry>
