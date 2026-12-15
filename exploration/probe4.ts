// Exploratory probe 4: UI Add User form (trimming, validation messages), password policy, length limits,
// terminated-employee login, ESS horizontal access via URL.
import { chromium, Browser } from '@playwright/test';

const BASE = 'https://opensource-demo.orangehrmlive.com';
const API = `${BASE}/web/index.php/api/v2`;
const tag = `qap${Date.now().toString().slice(-7)}`;
const PW = 'Probe!2345a';
const OUT = process.argv[2] ?? '.';

async function login(browser: Browser, user: string, pass: string) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(`${BASE}/web/index.php/auth/login`);
  await page.getByPlaceholder('Username').fill(user);
  await page.getByPlaceholder('Password').fill(pass);
  await page.getByRole('button', { name: 'Login' }).click();
  await page.waitForLoadState('networkidle');
  return { ctx, page, req: ctx.request };
}
async function show(label: string, p: Promise<any>) {
  const r = await p; const txt = await r.text();
  console.log(`## ${label} -> ${r.status()} ${txt.slice(0, 160)}`);
  try { return JSON.parse(txt); } catch { return null; }
}

(async () => {
  const browser = await chromium.launch();
  const admin = await login(browser, 'Admin', 'admin123');
  const a = admin.req; const page = admin.page;
  const emp = await show('create employee', a.post(`${API}/pim/employees`, { data: { firstName: 'Probe', lastName: tag, middleName: '', employeeId: '' } }));
  const empNumber = emp.data.empNumber;
  const created: number[] = [];
  const mk = async (username: string, password = PW, role = 2) => {
    const j = await show(`create user ${JSON.stringify(username)} pw=${JSON.stringify(password)}`, a.post(`${API}/admin/users`, { data: { username, password, status: true, userRoleId: role, empNumber } }));
    if (j?.data?.id) created.push(j.data.id); return j;
  };

  // Password policy matrix
  for (const pw of ['abcdefg', 'abcdefg1', 'Abcdefg1', '1234567', 'aaaaaaaa', 'Passw0rd', 'a'.repeat(64), 'a'.repeat(65) + '1']) await mk(`${tag}p${pw.length}${pw[0]}`, pw);
  // Username length
  await mk(`${tag}`.padEnd(40, 'x')); await mk(`${tag}`.padEnd(41, 'x'));

  // UI Add User with padded username
  await page.goto(`${BASE}/web/index.php/admin/saveSystemUser`);
  await page.waitForLoadState('networkidle');
  const form = page.locator('form');
  await page.getByRole('button', { name: 'Save' }).click();
  console.log('Empty-submit errors:', await page.locator('.oxd-input-field-error-message').allInnerTexts());
  const groups = page.locator('.oxd-input-group');
  const byLabel = (l: string) => groups.filter({ has: page.locator('label', { hasText: new RegExp(`^${l}$`) }) });
  await byLabel('User Role').locator('.oxd-select-text').click(); await page.getByRole('option', { name: 'ESS' }).click();
  await byLabel('Status').locator('.oxd-select-text').click(); await page.getByRole('option', { name: 'Enabled' }).click();
  await byLabel('Employee Name').locator('input').fill(`Probe ${tag}`);
  await page.getByRole('option', { name: new RegExp(tag) }).first().click();
  await byLabel('Username').locator('input').fill(`  ${tag}ui  `);
  await byLabel('Password').locator('input').fill('abc');
  await byLabel('Confirm Password').locator('input').fill('abd');
  await page.waitForTimeout(1500);
  console.log('Weak/mismatch errors:', await page.locator('.oxd-input-field-error-message').allInnerTexts());
  await page.screenshot({ path: `${OUT}/add-user-validation.png`, fullPage: true });
  await byLabel('Password').locator('input').fill(PW);
  await byLabel('Confirm Password').locator('input').fill(PW);
  const post = page.waitForRequest(r => r.method() === 'POST' && r.url().endsWith('/admin/users'));
  await page.getByRole('button', { name: 'Save' }).click();
  const pr = await post;
  console.log('UI POST payload:', pr.postData());
  const resp = await (await pr.response())!.json();
  if (resp?.data?.id) created.push(resp.data.id);
  await page.waitForURL(/viewSystemUsers/);
  await page.waitForLoadState('networkidle');
  // UI search by trimmed username
  const search = page.locator('.oxd-table-filter');
  await search.locator('.oxd-input-group', { hasText: 'Username' }).locator('input').fill(`${tag}ui`);
  await page.getByRole('button', { name: 'Search' }).click();
  await page.waitForLoadState('networkidle');
  console.log('UI search trimmed -> ', await page.locator('.orangehrm-horizontal-padding span').first().innerText().catch(() => '?'));
  await page.screenshot({ path: `${OUT}/search-padded-user.png`, fullPage: true });

  // Terminated employee: can their user still log in?
  const essName = `${tag}term`;
  await mk(essName);
  const reasons = await show('termination reasons', a.get(`${API}/pim/termination-reasons?limit=5`)).catch(() => null);
  const rid = reasons?.data?.[0]?.id ?? 1;
  await show('terminate employee', a.post(`${API}/pim/employees/${empNumber}/terminations`, { data: { terminationReasonId: rid, date: '2026-12-01', note: 'probe' } }));
  const t = await login(browser, essName, PW);
  console.log('Terminated employee login ->', t.page.url(), await t.page.locator('.oxd-alert-content-text').allInnerTexts());
  await show('users list shows past employee?', a.get(`${API}/admin/users?limit=50&username=${essName}`));

  // ESS horizontal access via UI URL
  const other = await login(browser, `${tag}`.padEnd(40, 'x'), PW).catch(() => null);
  if (other) {
    await other.page.goto(`${BASE}/web/index.php/pim/viewPersonalDetails/empNumber/7`);
    await other.page.waitForLoadState('networkidle');
    console.log('ESS viewing empNumber 7 personal details:', other.page.url(), (await other.page.locator('.oxd-layout-context').innerText()).slice(0, 120).replace(/\s+/g, ' '));
  }

  await show('cleanup users', a.delete(`${API}/admin/users`, { data: { ids: created } }));
  await show('cleanup employee', a.delete(`${API}/pim/employees`, { data: { ids: [empNumber] } }));
  await browser.close();
})();
