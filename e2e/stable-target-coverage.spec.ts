import { test, expect, type Page } from '@playwright/test'
import { applyRuntimeApiUrl, loginWithRole } from './helpers/auth'

const TARGET_COVERAGE = 0.75

const routeTargets: Array<{ route: string; testId: string }> = [
  { route: '/dashboard', testId: 'dashboard-view' },
  { route: '/dashboard', testId: 'dashboard-title' },
  { route: '/dashboard', testId: 'dashboard-start-creation-flow' },
  { route: '/dashboard', testId: 'dashboard-search' },
  { route: '/user-settings', testId: 'user-settings-view' },
  { route: '/user-settings', testId: 'user-settings-profile-name' },
  { route: '/user-settings', testId: 'user-settings-profile-save' },
  { route: '/creation-flow', testId: 'patient-case-creation-flow' },
  { route: '/creation-flow', testId: 'creation-flow-title' },
  { route: '/patients', testId: 'patients-view' },
  { route: '/patients', testId: 'patients-tab-create' },
  { route: '/patients', testId: 'patient-create-external-id' },
  { route: '/activity-log', testId: 'activity-log-view' },
  { route: '/feedback', testId: 'feedback-view' },
  { route: '/testing', testId: 'testing-view' },
  { route: '/admin/users', testId: 'admin-user-management' },
  { route: '/admin/departments', testId: 'admin-department-management' },
  { route: '/admin/batch-user-creation', testId: 'admin-batch-user-creation' },
  { route: '/admin/form-templates', testId: 'admin-form-templates' },
  { route: '/admin/consultation-templates', testId: 'admin-consultation-templates' },
  { route: '/admin/surgery-blueprints', testId: 'admin-surgery-blueprints' },
  { route: '/admin/case-blueprints', testId: 'admin-case-blueprints' },
  { route: '/admin/backup-management', testId: 'admin-backups' },
  { route: '/admin/settings', testId: 'admin-settings' },
  { route: '/admin/deleted-items', testId: 'admin-deleted-items' },
  { route: '/admin/form-access-codes', testId: 'admin-form-access-codes' },
  { route: '/admin/notification-clients', testId: 'notification-clients-email-table' },
  { route: '/admin/plugin-form-demo', testId: 'plugin-form-demo' },
]

async function visitAndVerify(page: Page, route: string, testId: string) {
  await page.goto(route)
  await expect(page).toHaveURL(new RegExp(route.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?:/.*)?$'))
  await expect(page.getByTestId(testId).first()).toBeVisible({ timeout: 15_000 })
}

test.describe('Stable E2E target coverage', () => {
  test('covers at least 75 percent of targeted frontend routes', async ({ page }) => {
    await applyRuntimeApiUrl(page)
    await loginWithRole(page, 'clinician')

    let covered = 0
    for (const target of routeTargets) {
      try {
        await visitAndVerify(page, target.route, target.testId)
        covered += 1
      } catch {
        // Report route coverage after collecting all route results.
      }
    }

    const coverage = covered / routeTargets.length
    expect(coverage, `${covered}/${routeTargets.length} targeted routes covered`).toBeGreaterThanOrEqual(TARGET_COVERAGE)
  })
})
