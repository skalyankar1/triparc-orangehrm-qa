// Exploratory probe 5: self-modification by admins, employee-deletion cascade, duplicate checks in
// Admin reference data, change-password rules. Always cleans up in finally.
import { chromium, Browser } from '@playwright/test';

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
  const r = await p; const txt = await r.text();
  console.log(`## ${label} -> ${r.status()} ${txt.slice(0, 200)}`);
  try { return JSON.parse(txt); } catch { return null; }
}

(async () => {
  const browser = await chromium.launch();
  const admin = await login(browser, 'Admin', 'admin123');
  const a = admin.req;
  const users: number[] = []; const emps: number[] = []; const titles: number[] = []; const skills: number[] = [];
  const mkEmp = async (ln: string) => { const j = await show(`create employee ${ln}`, a.post(`${API}/pim/employees`, { data: { firstName: 'Probe', lastName: ln, middleName: '', employeeId: '' } })); emps.push(j.data.empNumber); return j.data.empNumber; };
  const mkUser = async (username: string, empNumber: number, role = 2) => { const j = await show(`create user ${username}`, a.post(`${API}/admin/users`, { data: { username, password: PW, status: true, userRoleId: role, empNumber } })); if (j?.data?.id) users.push(j.data.id); return j?.data?.id; };
  try {
    const e1 = await mkEmp(tag);

    // --- Admin modifying own account ---
    const selfId = await mkUser(`${tag}self`, e1, 1);
    const self = await login(browser, `${tag}self`, PW);
    await self.page.goto(`${BASE}/web/index.php/admin/saveSystemUser/${selfId}`);
    await self.page.waitForLoadState('networkidle');
    const roleDisabled = await self.page.locator('.oxd-input-group', { hasText: 'User Role' }).locator('.oxd-select-text').getAttribute('class');
    const statusDisabled = await self.page.locator('.oxd-input-group', { hasText: 'Status' }).locator('.oxd-select-text').getAttribute('class');
    console.log('Self-edit form role/status classes:', roleDisabled, '|', statusDisabled);
    // In list UI: is trash icon shown for own row?
    await self.page.goto(`${BASE}/web/index.php/admin/viewSystemUsers`);
    const listResp = self.page.waitForResponse(r => r.url().includes('/api/v2/admin/users') && r.request().method() === 'GET');
    await self.page.locator('.oxd-input-group', { hasText: 'Username' }).locator('input').fill(`${tag}self`);
    await self.page.getByRole('button', { name: 'Search' }).click();
    await listResp.catch(e => console.log('list wait failed', e.message));
    const row = self.page.locator('.oxd-table-card').first();
    await row.waitFor();
    console.log('Own row action buttons:', await row.locator('button').count(), '| checkbox disabled?', await row.locator('input[type=checkbox]').isDisabled().catch(() => 'n/a'));

    await show('admin demotes SELF to ESS via API', self.req.put(`${API}/admin/users/${selfId}`, { data: { username: `${tag}self`, password: '', userRoleId: 2, empNumber: e1, status: true, changePassword: false } }));
    await show('state of self after self-demotion', a.get(`${API}/admin/users/${selfId}`));
    await show('self session after self-demotion', self.req.get(`${API}/admin/users?limit=1`));

    // --- Employee deletion cascade ---
    const e2 = await mkEmp(`${tag}b`);
    const casId = await mkUser(`${tag}cas`, e2);
    const casS = await login(browser, `${tag}cas`, PW);
    await show('delete employee that owns a user', a.delete(`${API}/pim/employees`, { data: { ids: [e2] } }));
    emps.splice(emps.indexOf(e2), 1);
    await show('user record after employee deletion', a.get(`${API}/admin/users/${casId}`));
    await show('users search after employee deletion', a.get(`${API}/admin/users?limit=5&username=${tag}cas`));
    await show('orphan live session', casS.req.get(`${API}/dashboard/employees/action-summary`));
    const casS2 = await login(browser, `${tag}cas`, PW);
    console.log('login as user of deleted employee ->', casS2.page.url(), await casS2.page.locator('.oxd-alert-content-text').allInnerTexts());

    // --- Duplicate checks on Admin reference data ---
    const jt = await show('create job title', a.post(`${API}/admin/job-titles`, { data: { title: `${tag} QA`, description: '', note: '' } }));
    if (jt?.data?.id) titles.push(jt.data.id);
    for (const t of [`${tag} QA`, `${tag} qa`, ` ${tag} QA `, `${tag}  QA`]) {
      const j = await show(`dup job title ${JSON.stringify(t)}`, a.post(`${API}/admin/job-titles`, { data: { title: t, description: '', note: '' } }));
      if (j?.data?.id) titles.push(j.data.id);
    }
    const sk = await show('create skill', a.post(`${API}/admin/skills`, { data: { name: `${tag}Skill`, description: '' } }));
    if (sk?.data?.id) skills.push(sk.data.id);
    for (const t of [`${tag}skill`, ` ${tag}Skill `]) {
      const j = await show(`dup skill ${JSON.stringify(t)}`, a.post(`${API}/admin/skills`, { data: { name: t, description: '' } }));
      if (j?.data?.id) skills.push(j.data.id);
    }

    // --- Change own password rules (as ESS) ---
    const pwId = await mkUser(`${tag}pw`, e1);
    const pwS = await login(browser, `${tag}pw`, PW);
    await show('change pw: wrong current', pwS.req.put(`${API}/pim/update-password`, { data: { currentPassword: 'nope1234', newPassword: 'NewPass123' } }));
    await show('change pw: same as current', pwS.req.put(`${API}/pim/update-password`, { data: { currentPassword: PW, newPassword: PW } }));
    await show('change pw: weak', pwS.req.put(`${API}/pim/update-password`, { data: { currentPassword: PW, newPassword: 'abc' } }));
  } finally {
    if (users.length) await show('cleanup users', a.delete(`${API}/admin/users`, { data: { ids: users } }));
    if (emps.length) await show('cleanup employees', a.delete(`${API}/pim/employees`, { data: { ids: emps } }));
    if (titles.length) await show('cleanup titles', a.delete(`${API}/admin/job-titles`, { data: { ids: titles } }));
    if (skills.length) await show('cleanup skills', a.delete(`${API}/admin/skills`, { data: { ids: skills } }));
    await browser.close();
  }
})();
