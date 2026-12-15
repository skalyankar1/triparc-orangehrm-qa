// Exploratory probe 1: login, inspect Admin > User Management UI and backing API.
import { chromium } from '@playwright/test';

const BASE = 'https://opensource-demo.orangehrmlive.com';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const apiCalls: string[] = [];
  page.on('request', r => { if (r.url().includes('/api/')) apiCalls.push(`${r.method()} ${r.url()}`); });

  await page.goto(`${BASE}/web/index.php/auth/login`);
  console.log('Login page creds text:', (await page.locator('.orangehrm-login-error, .oxd-sheet').allInnerTexts()).join(' | '));
  await page.getByPlaceholder('Username').fill('Admin');
  await page.getByPlaceholder('Password').fill('admin123');
  await page.getByRole('button', { name: 'Login' }).click();
  await page.waitForURL(/dashboard/);
  await page.goto(`${BASE}/web/index.php/admin/viewSystemUsers`);
  await page.waitForLoadState('networkidle');
  console.log('API calls:', [...new Set(apiCalls)].join('\n'));

  const users = await page.request.get(`${BASE}/web/index.php/api/v2/admin/users?limit=200&offset=0&sortField=u.userName&sortOrder=ASC`);
  const body = await users.json();
  console.log('users total:', body.meta?.total);
  for (const u of body.data.slice(0, 50)) {
    console.log(u.id, u.userName, u.userRole?.name, u.status, u.employee?.firstName, u.employee?.lastName, u.employee?.terminationId);
  }
  await browser.close();
})();
