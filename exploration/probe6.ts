// Exploratory probe 6: UI behaviour when an admin deletes their own row; Employee Name filter behaviour.
import { chromium } from '@playwright/test';

const BASE = 'https://opensource-demo.orangehrmlive.com';
const API = `${BASE}/web/index.php/api/v2`;
const tag = `qap${Date.now().toString().slice(-7)}`;
const PW = 'Probe!2345a';
const OUT = process.argv[2] ?? '.';

(async () => {
  const browser = await chromium.launch();
  const ctxA = await browser.newContext(); const pa = await ctxA.newPage(); const a = ctxA.request;
  await pa.goto(`${BASE}/web/index.php/auth/login`);
  await pa.getByPlaceholder('Username').fill('Admin'); await pa.getByPlaceholder('Password').fill('admin123');
  await pa.getByRole('button', { name: 'Login' }).click(); await pa.waitForURL(/dashboard/);
  const emp = (await (await a.post(`${API}/pim/employees`, { data: { firstName: 'Probe', lastName: tag, middleName: '', employeeId: '' } })).json()).data.empNumber;
  const uid = (await (await a.post(`${API}/admin/users`, { data: { username: `${tag}self`, password: PW, status: true, userRoleId: 1, empNumber: emp } })).json()).data.id;
  try {
    const ctx = await browser.newContext(); const p = await ctx.newPage();
    await p.goto(`${BASE}/web/index.php/auth/login`);
    await p.getByPlaceholder('Username').fill(`${tag}self`); await p.getByPlaceholder('Password').fill(PW);
    await p.getByRole('button', { name: 'Login' }).click(); await p.waitForURL(/dashboard/);
    await p.goto(`${BASE}/web/index.php/admin/viewSystemUsers`);
    await p.locator('.oxd-table-card').first().waitFor();
    const listResp = p.waitForResponse(r => r.url().includes('/api/v2/admin/users?') && r.status() === 200);
    await p.locator('.oxd-input-group', { hasText: 'Username' }).locator('input').fill(`${tag}self`);
    await p.getByRole('button', { name: 'Search' }).click();
    await listResp;
    const row = p.locator('.oxd-table-card').filter({ hasText: `${tag}self` });
    await row.waitFor();
    console.log('Own row buttons html:', await row.locator('button').evaluateAll(bs => bs.map(b => b.innerHTML.slice(0, 60))));
    await row.locator('button:has(.bi-trash)').click(); // trash icon
    await p.waitForTimeout(1500);
    console.log('Dialog visible?', await p.getByRole('button', { name: /Yes, Delete/ }).isVisible());
    console.log('Toasts:', await p.locator('.oxd-toast').allInnerTexts());
    await p.screenshot({ path: `${OUT}/self-delete.png`, fullPage: true });

    // Bulk delete including self + another user
    const other = (await (await a.post(`${API}/admin/users`, { data: { username: `${tag}oth`, password: PW, status: true, userRoleId: 2, empNumber: emp } })).json()).data.id;
    await p.reload(); await p.locator('.oxd-table-card').first().waitFor();
    const lr2 = p.waitForResponse(r => r.url().includes('/api/v2/admin/users?') && r.status() === 200);
    await p.locator('.oxd-input-group', { hasText: 'Username' }).locator('input').fill('');
    await p.locator('.oxd-input-group', { hasText: 'Employee Name' }).locator('input').fill(`Probe ${tag}`);
    await p.getByRole('option', { name: new RegExp(tag) }).first().click();
    await p.getByRole('button', { name: 'Search' }).click();
    await lr2;
    await p.locator('.oxd-table-card').filter({ hasText: `${tag}oth` }).waitFor();
    console.log('Rows for employee:', await p.locator('.oxd-table-card').count());
    await p.locator('.oxd-table-header .oxd-checkbox-input').click();
    await p.getByRole('button', { name: /Delete Selected/ }).click();
    await p.getByRole('button', { name: /Yes, Delete/ }).click();
    const del2 = await p.waitForResponse(r => r.request().method() === 'DELETE');
    console.log('UI bulk delete (self+other) ->', del2.request().postData(), del2.status(), await del2.text());
    await p.waitForTimeout(1500);
    console.log('Toasts:', await p.locator('.oxd-toast').allInnerTexts());
    console.log('other still exists?', (await a.get(`${API}/admin/users/${other}`)).status());

    // Employee Name typed but not selected
    await p.reload(); await p.locator('.oxd-table-card').first().waitFor();
    await p.locator('.oxd-input-group', { hasText: 'Employee Name' }).locator('input').fill('zzzz-no-such');
    await p.getByRole('button', { name: 'Search' }).click();
    await p.waitForTimeout(1000);
    console.log('Unselected employee name errors:', await p.locator('.oxd-input-field-error-message').allInnerTexts());
    await a.delete(`${API}/admin/users`, { data: { ids: [other] } }).catch(() => {});
  } finally {
    console.log('cleanup', (await a.delete(`${API}/admin/users`, { data: { ids: [uid] } })).status(), (await a.delete(`${API}/pim/employees`, { data: { ids: [emp] } })).status());
    await browser.close();
  }
})();
