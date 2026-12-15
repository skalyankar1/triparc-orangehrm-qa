import { test as setup, expect } from '@playwright/test';
import { env, ADMIN_STORAGE_STATE } from '../src/config/env';
import { LoginPage } from '../src/pages/LoginPage';
import { AppShell } from '../src/pages/AppShell';

// Log in as Admin once and save the session; every test starts from it (browser + adminApi).
// Other roles log in inside the test via loginAs, since their accounts don't exist yet.
setup('authenticate as Admin', async ({ page }) => {
  const login = new LoginPage(page);
  await login.goto();
  await login.login(env.adminUsername, env.adminPassword);
  await new AppShell(page).expectOnDashboard();
  await expect(new AppShell(page).menuItem('Admin')).toBeVisible();
  await page.context().storageState({ path: ADMIN_STORAGE_STATE });
});
