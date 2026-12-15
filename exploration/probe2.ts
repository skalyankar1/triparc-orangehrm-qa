// Exploratory probe 2: role-based access control and user-management validation.
// Creates its own throwaway employee + users and deletes them at the end.
import { chromium, APIRequestContext, Browser } from '@playwright/test';

const BASE = 'https://opensource-demo.orangehrmlive.com';
const API = `${BASE}/web/index.php/api/v2`;
const tag = `qap${Date.now().toString().slice(-7)}`;
const PW = 'Probe!2345a';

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
  const r = await p;
  let txt = await r.text();
  console.log(`\n## ${label}\n   -> ${r.status()} ${txt.slice(0, 300)}`);
  try { return JSON.parse(txt); } catch { return null; }
}

(async () => {
  const browser = await chromium.launch();
  const admin = await login(browser, 'Admin', 'admin123');
  const a = admin.req;

  const emp = await show('create employee', a.post(`${API}/pim/employees`, { data: { firstName: 'Probe', lastName: tag, middleName: '', employeeId: '' } }));
  const empNumber = emp.data.empNumber;

  const ess = await show('create ESS user', a.post(`${API}/admin/users`, { data: { username: `${tag}ess`, password: PW, status: true, userRoleId: 2, empNumber } }));
  const essId = ess?.data?.id;

  // --- validation ---
  await show('duplicate username (same case)', a.post(`${API}/admin/users`, { data: { username: `${tag}ess`, password: PW, status: true, userRoleId: 2, empNumber } }));
  const upper = await show('duplicate username (different case)', a.post(`${API}/admin/users`, { data: { username: `${tag}ESS`.toUpperCase(), password: PW, status: true, userRoleId: 2, empNumber } }));
  const spaced = await show('username with leading/trailing spaces', a.post(`${API}/admin/users`, { data: { username: `  ${tag}sp  `, password: PW, status: true, userRoleId: 2, empNumber } }));
  await show('short username (4 chars)', a.post(`${API}/admin/users`, { data: { username: 'ab12', password: PW, status: true, userRoleId: 2, empNumber } }));
  const weak = await show('weak password "a"', a.post(`${API}/admin/users`, { data: { username: `${tag}weak`, password: 'a', status: true, userRoleId: 2, empNumber } }));
  const xss = await show('html in username', a.post(`${API}/admin/users`, { data: { username: `${tag}<b>x</b>`, password: PW, status: true, userRoleId: 2, empNumber } }));
  await show('validate endpoint for case-variant', a.get(`${API}/admin/validation/user-name?userName=${encodeURIComponent(`${tag}ESS`.toUpperCase())}`));

  // --- ESS access control ---
  const essS = await login(browser, `${tag}ess`, PW);
  console.log('\nESS landed on:', essS.page.url());
  console.log('ESS menu:', (await essS.page.locator('.oxd-main-menu-item').allInnerTexts()).join(', '));
  await essS.page.goto(`${BASE}/web/index.php/admin/viewSystemUsers`);
  await essS.page.waitForLoadState('networkidle');
  console.log('ESS -> /admin/viewSystemUsers url:', essS.page.url(), '| text:', (await essS.page.locator('body').innerText()).slice(0, 120).replace(/\s+/g, ' '));
  await show('ESS GET admin/users', essS.req.get(`${API}/admin/users?limit=5`));
  await show('ESS GET admin/users/1', essS.req.get(`${API}/admin/users/1`));
  await show('ESS PUT self -> Admin role', essS.req.put(`${API}/admin/users/${essId}`, { data: { username: `${tag}ess`, userRoleId: 1, empNumber, status: true, changePassword: false } }));
  await show('ESS POST create admin user', essS.req.post(`${API}/admin/users`, { data: { username: `${tag}evil`, password: PW, status: true, userRoleId: 1, empNumber } }));
  await show('ESS GET pim/employees', essS.req.get(`${API}/pim/employees?limit=3`));
  await show('ESS GET employee 7 personal details', essS.req.get(`${API}/pim/employees/7/personal-details`));
  await show('ESS GET admin/job-titles', essS.req.get(`${API}/admin/job-titles?limit=3`));

  // --- disable user while session active, then fresh login ---
  await show('admin disables ESS', a.put(`${API}/admin/users/${essId}`, { data: { username: `${tag}ess`, userRoleId: 2, empNumber, status: false, changePassword: false } }));
  await show('ESS existing session after disable: GET own personal details', essS.req.get(`${API}/pim/employees/${empNumber}/personal-details`));
  const dis = await login(browser, `${tag}ess`, PW);
  console.log('Disabled user login url:', dis.page.url(), '| alert:', await dis.page.locator('.oxd-alert-content-text').allInnerTexts());

  // --- admin-role user deleting self ---
  const adm2 = await show('create 2nd Admin user', a.post(`${API}/admin/users`, { data: { username: `${tag}adm`, password: PW, status: true, userRoleId: 1, empNumber } }));
  const adm2S = await login(browser, `${tag}adm`, PW);
  await show('admin2 deletes self via API', adm2S.req.delete(`${API}/admin/users`, { data: { ids: [adm2?.data?.id] } }));

  // --- search ---
  await show('search exact username', a.get(`${API}/admin/users?limit=50&offset=0&username=${tag}ess`));
  await show('search username uppercase', a.get(`${API}/admin/users?limit=50&offset=0&username=${`${tag}ess`.toUpperCase()}`));
  await show('search partial username', a.get(`${API}/admin/users?limit=50&offset=0&username=${tag}`));

  // --- cleanup ---
  const ids = [essId, upper?.data?.id, spaced?.data?.id, weak?.data?.id, xss?.data?.id, adm2?.data?.id].filter(Boolean);
  await show('cleanup users', a.delete(`${API}/admin/users`, { data: { ids } }));
  await show('cleanup employee', a.delete(`${API}/pim/employees`, { data: { ids: [empNumber] } }));
  await browser.close();
})();
