import { test, expect } from '@playwright/test';
import { applyRuntimeApiUrl, ensureAuthDir, getStorageStatePath, loginWithRole } from '../helpers/auth';

const URL = 'http://localhost:5173/';

test.describe('Authentication flow', () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeEach(async () => {
    ensureAuthDir();
  });

  test('E2E testing: check that login with incorrect credentials fails', async ({ page }) => {
    await applyRuntimeApiUrl(page);
    await page.goto(URL);

    await page.getByTestId('login-username').locator('input').first().click();
    await page.getByTestId('login-username').locator('input').first().fill('fakeuser');
    await page.getByTestId('login-username').locator('input').first().press('Tab');
    await page.getByTestId('login-password').locator('input').first().fill('FakePassword');
    await page.getByTestId('login-submit').press('Enter');
    await expect(page.getByTestId('app-notification-error')).toBeVisible();
  });

  test('E2E testing: check that login and logout flow works', async ({ page }) => {
    await test.step('login', async () => {
      await loginWithRole(page, 'clinician');
      await expect(page.getByTestId('dashboard-start-creation-flow')).toBeVisible();
      await expect(page.getByTestId('app-logout-button')).toBeVisible();
    });

    await test.step('logout', async () => {
      await page.getByTestId('app-logout-button').click();
      await expect(page.getByTestId('login-username')).toBeVisible();
    });
  });

  test('E2E testing: reuses stored auth state for a clinician', async ({ browser }) => {
    const context = await browser.newContext({ storageState: getStorageStatePath('clinician') });
    const page = await context.newPage();

    await applyRuntimeApiUrl(page);
    await page.goto(URL);
    await expect(page.getByTestId('dashboard-start-creation-flow')).toBeVisible();

    await context.close();
  });
});