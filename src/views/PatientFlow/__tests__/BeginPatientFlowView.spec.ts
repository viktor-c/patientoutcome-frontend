import { ref } from 'vue'
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import BeginPatientFlowView from '../BeginPatientFlowView.vue'

const {
  pushSpy,
  isValidCodeMock,
  getCodeAvailabilityStatusMock,
  submitCaseContactReportMock,
  getCaseContactCaptchaMock,
  MockResponseError,
} = vi.hoisted(() => {
  class HoistedMockResponseError extends Error {
    response: { status: number; json: () => Promise<{ message: string }> }

    constructor(status: number, message: string) {
      super(message)
      this.response = {
        status,
        json: async () => ({ message }),
      }
    }
  }

  return {
    pushSpy: vi.fn(),
    isValidCodeMock: vi.fn(),
    getCodeAvailabilityStatusMock: vi.fn(),
    submitCaseContactReportMock: vi.fn(),
    getCaseContactCaptchaMock: vi.fn(),
    MockResponseError: HoistedMockResponseError,
  }
})

vi.mock('vue-router', () => ({
  useRouter: () => ({
    push: pushSpy,
  }),
}))

vi.mock('vue-i18n', () => ({
  useI18n: () => ({
    t: (key: string) => key,
    locale: ref('en-US'),
  }),
}))

vi.mock('@/stores/notifierStore', () => ({
  useNotifierStore: () => ({
    notify: vi.fn(),
  }),
}))

vi.mock('@/api', () => ({
  ResponseError: MockResponseError,
  codeApi: {
    isValidCode: isValidCodeMock,
  },
  caseContactApi: {
    submitCaseContactReport: submitCaseContactReportMock,
    getCaseContactCaptcha: getCaseContactCaptchaMock,
  },
  getCodeAvailabilityStatus: getCodeAvailabilityStatusMock,
}))

vi.mock('@/components/NotificationPreferences.vue', () => ({
  default: {
    name: 'NotificationPreferences',
    props: {
      caseAccessToken: {
        type: String,
        required: false,
      },
    },
    template: '<div class="notification-preferences-stub">{{ caseAccessToken }}</div>',
  },
}))

describe('BeginPatientFlowView.vue', () => {
  const vuetify = createVuetify({ components, directives })

  beforeEach(() => {
    vi.useFakeTimers()
    vi.clearAllMocks()
    isValidCodeMock.mockRejectedValue(
      new MockResponseError(400, 'Consultation is not currently active for external form access'),
    )
    getCodeAvailabilityStatusMock.mockResolvedValue({
      hasActiveConsultation: false,
      hasAnyConsultations: true,
      nextConsultationDate: '2027-01-15T10:30:00.000Z',
      nextAccessWindowStart: '2027-01-12T00:00:00.000Z',
      notificationsAvailable: true,
    })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows unavailable consultation state and notification activation for valid but inactive code', async () => {
    const wrapper = mount(BeginPatientFlowView, {
      props: {
        code: 'ABCDE',
      },
      global: {
        plugins: [vuetify],
      },
    })

    await vi.runAllTimersAsync()
    await flushPromises()

    expect(isValidCodeMock).toHaveBeenCalledWith({ code: 'ABCDE' })
    expect(getCodeAvailabilityStatusMock).toHaveBeenCalledWith('ABCDE')
    expect(wrapper.text()).toContain('flow.unavailableTitle')
    expect(wrapper.text()).toContain('flow.nextConsultationDateLabel')

    const notificationPreferences = wrapper.findComponent({ name: 'NotificationPreferences' })
    expect(notificationPreferences.exists()).toBe(true)
    expect(notificationPreferences.props('caseAccessToken')).toBe('ABCDE')
  })

  it('opens completion info page from unavailable consultation state', async () => {
    const wrapper = mount(BeginPatientFlowView, {
      props: {
        code: 'ABCDE',
      },
      global: {
        plugins: [vuetify],
      },
    })

    await vi.runAllTimersAsync()
    await flushPromises()

    const infoButton = wrapper.findAllComponents({ name: 'VBtn' })
      .find((button) => button.text().includes('flow.openInformationPage'))
    expect(infoButton).toBeDefined()

    await infoButton!.trigger('click')

    expect(pushSpy).toHaveBeenCalledWith({
      name: 'completioninfo',
      query: { caseAccessToken: 'ABCDE' },
    })
  })

  it('still shows unavailable state and notification options when availability lookup fails', async () => {
    getCodeAvailabilityStatusMock.mockRejectedValueOnce(new Error('availability lookup failed'))

    const wrapper = mount(BeginPatientFlowView, {
      props: {
        code: 'ABCDE',
      },
      global: {
        plugins: [vuetify],
      },
    })

    await vi.runAllTimersAsync()
    await flushPromises()

    expect(wrapper.text()).toContain('flow.unavailableTitle')
    const notificationPreferences = wrapper.findComponent({ name: 'NotificationPreferences' })
    expect(notificationPreferences.exists()).toBe(true)
    expect(notificationPreferences.props('caseAccessToken')).toBe('ABCDE')
  })
})
