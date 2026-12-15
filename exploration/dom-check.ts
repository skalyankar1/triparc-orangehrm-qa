// DOM check used to decide the locator strategy (label association, ARIA roles, exact messages).
import { chromium } from '@playwright/test';
const BASE = 'https://opensource-demo.orangehrmlive.com';
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto(`${BASE}/web/index.php/auth/login`);
  await p.getByPlaceholder('Username').fill('Admin'); await p.getByPlaceholder('Password').fill('admin123');
  await p.getByRole('button', { name: 'Login' }).click(); await p.waitForURL(/dashboard/);
  await p.goto(`${BASE}/web/index.php/admin/viewSystemUsers`);
  await p.locator('.oxd-table-card').first().waitFor();
  console.log('labels with for=:', await p.locator('label[for]').count(), '| getByLabel Username count:', await p.getByLabel('Username').count());
  console.log('role table:', await p.getByRole('table').count(), 'rows:', await p.getByRole('row').count(), 'cells:', await p.getByRole('cell').count(), 'columnheaders:', await p.getByRole('columnheader').count());
  console.log('menu links:', await p.getByRole('navigation').getByRole('link').allInnerTexts());
  console.log('first row html:', (await p.getByRole('row').nth(1).innerHTML()).slice(0, 600));
  await p.goto(`${BASE}/web/index.php/admin/saveSystemUser`);
  await p.getByRole('button', { name: 'Save' }).waitFor();
  const grp = (l: string) => p.locator('.oxd-input-group').filter({ has: p.locator('label', { hasText: new RegExp(`^${l}$`) }) }).locator('input');
  await grp('Username').fill('ADMIN'); await grp('Password').fill('abcdefgh'); await grp('Confirm Password').fill('abcdefgh');
  await p.waitForTimeout(2500);
  console.log('msgs (dup ADMIN, no-digit pw):', await p.locator('.oxd-input-field-error-message').allInnerTexts());
  await grp('Username').fill('abc'); await grp('Password').fill('12345678'); await p.waitForTimeout(1500);
  console.log('msgs (short user, digits only):', await p.locator('.oxd-input-field-error-message').allInnerTexts());
  console.log('combobox count:', await p.getByRole('combobox').count(), '| listbox?', await p.getByRole('listbox').count());
  await b.close();
})();
