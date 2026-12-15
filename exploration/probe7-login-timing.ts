// Probe 7: is the "Account disabled" login path slow, or the demo in general?
// Times page load and submit->outcome separately for: valid, wrong password, disabled.
import { chromium, Browser } from '@playwright/test';
const BASE = 'https://opensource-demo.orangehrmlive.com';
const API = `${BASE}/web/index.php/api/v2`;
const tag = `qap${Date.now().toString().slice(-7)}`;
const PW = 'Probe!2345a';

async function timedLogin(browser: Browser, user: string, pass: string, label: string) {
  const ctx = await browser.newContext(); const p = await ctx.newPage();
  let t = Date.now();
  await p.goto(`${BASE}/web/index.php/auth/login`, { timeout: 60_000 });
  await p.getByPlaceholder('Username').waitFor();
  const load = Date.now() - t;
  await p.getByPlaceholder('Username').fill(user); await p.getByPlaceholder('Password').fill(pass);
  t = Date.now();
  await p.getByRole('button', { name: 'Login' }).click();
  await Promise.race([p.waitForURL(/dashboard/, { timeout: 90_000 }), p.getByRole('alert').waitFor({ timeout: 90_000 })]);
  const submit = Date.now() - t;
  const alert = await p.getByRole('alert').innerText().catch(() => '');
  console.log(`${label.padEnd(16)} load ${String(load).padStart(6)}ms  submit->outcome ${String(submit).padStart(6)}ms  ${alert.trim() || p.url()}`);
  await ctx.close();
}

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext(); const pa = await ctx.newPage(); const a = ctx.request;
  await pa.goto(`${BASE}/web/index.php/auth/login`, { timeout: 60_000 });
  await pa.getByPlaceholder('Username').fill('Admin'); await pa.getByPlaceholder('Password').fill('admin123');
  await pa.getByRole('button', { name: 'Login' }).click(); await pa.waitForURL(/dashboard/);
  const emp = (await (await a.post(`${API}/pim/employees`, { data: { firstName: 'Probe', lastName: tag, middleName: '', employeeId: '' } })).json()).data.empNumber;
  const id = (await (await a.post(`${API}/admin/users`, { data: { username: `${tag}d`, password: PW, status: true, userRoleId: 2, empNumber: emp } })).json()).data.id;
  try {
    for (let i = 0; i < 2; i++) {
      await timedLogin(browser, `${tag}d`, PW, 'valid');
      await timedLogin(browser, `${tag}d`, 'Wrong1234', 'wrong password');
    }
    await a.put(`${API}/admin/users/${id}`, { data: { username: `${tag}d`, password: '', userRoleId: 2, empNumber: emp, status: false, changePassword: false } });
    for (let i = 0; i < 3; i++) await timedLogin(browser, `${tag}d`, PW, 'disabled');
    await timedLogin(browser, `${tag}d`, 'Wrong1234', 'disabled+wrong');
  } finally {
    await a.delete(`${API}/admin/users`, { data: { ids: [id] } }); await a.delete(`${API}/pim/employees`, { data: { ids: [emp] } });
    await browser.close();
  }
})();
