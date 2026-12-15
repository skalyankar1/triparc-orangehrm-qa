// Exploratory probe 3: session behaviour on disable / demote / delete, whitespace usernames, UI edit payload.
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
  console.log(`\n## ${label}\n   -> ${r.status()} ${txt.slice(0, 260)}`);
  try { return JSON.parse(txt); } catch { return null; }
}

(async () => {
  const browser = await chromium.launch();
  const admin = await login(browser, 'Admin', 'admin123');
  const a = admin.req;
  const emp = await show('create employee', a.post(`${API}/pim/employees`, { data: { firstName: 'Probe', lastName: tag, middleName: '', employeeId: '' } }));
  const empNumber = emp.data.empNumber;
  const mk = (username: string, role = 2) => a.post(`${API}/admin/users`, { data: { username, password: PW, status: true, userRoleId: role, empNumber } });
  const created: number[] = [];
  const track = (j: any) => { if (j?.data?.id) created.push(j.data.id); return j; };

  // Capture the real UI edit payload
  const ess = track(await show('create ESS', mk(`${tag}ess`)));
  const essId = ess.data.id;
  await admin.page.goto(`${BASE}/web/index.php/admin/saveSystemUser/${essId}`);
  await admin.page.waitForLoadState('networkidle');
  const putReq = admin.page.waitForRequest(r => r.method() === 'PUT' && r.url().includes('/admin/users/'));
  await admin.page.getByRole('button', { name: 'Save' }).click();
  const pr = await putReq;
  console.log('\nUI PUT payload:', pr.postData());

  // ESS UI on admin URL
  const essS = await login(browser, `${tag}ess`, PW);
  await essS.page.goto(`${BASE}/web/index.php/admin/viewSystemUsers`);
  await essS.page.waitForLoadState('networkidle');
  await essS.page.screenshot({ path: `${OUT}/ess-admin-url.png`, fullPage: true });
  console.log('ESS on admin url, main text:', (await essS.page.locator('.oxd-layout-context').innerText()).slice(0, 200).replace(/\s+/g, ' '));

  // Disable while session active
  const upd = (id: number, username: string, role: number, status: boolean) =>
    a.put(`${API}/admin/users/${id}`, { data: { username, password: "", userRoleId: role, empNumber, status, changePassword: false } });
  await show('admin disables ESS (UI-shaped payload)', upd(essId, `${tag}ess`, 2, false));
  await show('ESS live session after disable: own details', essS.req.get(`${API}/pim/employees/${empNumber}/personal-details`));
  await essS.page.reload(); await essS.page.waitForLoadState('networkidle');
  console.log('ESS live session after disable, page url:', essS.page.url());
  const dis = await login(browser, `${tag}ess`, PW);
  console.log('Disabled fresh login url:', dis.page.url(), '| alert:', await dis.page.locator('.oxd-alert-content-text').allInnerTexts());

  // Demote Admin while session active
  const adm = track(await show('create Admin-role user', mk(`${tag}adm`, 1)));
  const admS = await login(browser, `${tag}adm`, PW);
  await show('admin2 GET users before demote', admS.req.get(`${API}/admin/users?limit=1`));
  await show('demote admin2 -> ESS', upd(adm.data.id, `${tag}adm`, 2, true));
  await show('admin2 GET users AFTER demote (live session)', admS.req.get(`${API}/admin/users?limit=1`));
  await show('admin2 create Admin user AFTER demote (live session)', admS.req.post(`${API}/admin/users`, { data: { username: `${tag}esc`, password: PW, status: true, userRoleId: 1, empNumber } })).then(track);

  // Delete user while session active
  const del = track(await show('create ESS to delete', mk(`${tag}del`)));
  const delS = await login(browser, `${tag}del`, PW);
  await show('admin deletes user', a.delete(`${API}/admin/users`, { data: { ids: [del.data.id] } }));
  await show('deleted user live session: own details', delS.req.get(`${API}/pim/employees/${empNumber}/personal-details`));

  // Whitespace usernames
  const base = track(await show('create base user', mk(`${tag}ws`)));
  const pad = track(await show('create padded duplicate " <base> "', mk(` ${tag}ws `)));
  const uniqPad = track(await show('create unique padded "  <tag>pad  "', mk(`  ${tag}pad  `)));
  for (const u of [`  ${tag}pad  `, `${tag}pad`]) {
    const s = await login(browser, u, PW);
    console.log(`login as ${JSON.stringify(u)} ->`, s.page.url(), await s.page.locator('.oxd-alert-content-text').allInnerTexts());
  }
  await show('search by trimmed name for padded user', a.get(`${API}/admin/users?limit=50&username=${tag}pad`));
  const trimS = await login(browser, `${tag}ws`, PW);
  const me = await show('who am I after logging in as trimmed name', trimS.req.get(`${API}/pim/employees/${empNumber}/personal-details`));
  await show('search users by "<base>"', a.get(`${API}/admin/users?limit=50&username=${tag}ws`));

  await show('cleanup users', a.delete(`${API}/admin/users`, { data: { ids: created.filter(id => id !== del.data.id) } }));
  await show('cleanup employee', a.delete(`${API}/pim/employees`, { data: { ids: [empNumber] } }));
  await browser.close();
})();
