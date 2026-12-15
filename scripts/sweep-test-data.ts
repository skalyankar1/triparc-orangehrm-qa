// Finds records left over from killed runs (normal runs clean up in the testData fixture).
// The patterns only match what src/data/factories.ts generates, so other people's data on the
// demo is never touched.
//
//   npm run sweep              # just list
//   npm run sweep -- --delete
import { request } from '@playwright/test';
import { env } from '../src/config/env';
import { API_PREFIX } from '../src/api/OrangeHrmApi';

const USERNAME = /^qa[a-z]{2,4}[0-9a-f]{8}$/;
const EMPLOYEE_LAST_NAME = /^Auto[0-9a-f]{8}$/;

(async () => {
  const doDelete = process.argv.includes('--delete');
  const ctx = await request.newContext({ baseURL: env.baseUrl });
  // Log in without a browser: grab the CSRF token from the login page HTML first.
  const loginPage = await (await ctx.get('/web/index.php/auth/login')).text();
  const token = loginPage.match(/:token="&quot;([^&]+)&quot;"/)?.[1];
  if (!token) throw new Error('Could not read login token from the login page');
  await ctx.post('/web/index.php/auth/validate', {
    form: { _token: token, username: env.adminUsername, password: env.adminPassword },
  });

  const users = (await (await ctx.get(`${API_PREFIX}/admin/users`, { params: { limit: 500 } })).json()).data as any[];
  const strayUsers = users.filter((u) => USERNAME.test(u.userName.trim()));
  const emps = (await (await ctx.get(`${API_PREFIX}/pim/employees`, { params: { limit: 500, nameOrId: 'Qa Auto', includeEmployees: 'currentAndPast' } })).json()).data as any[];
  const strayEmps = emps.filter((e) => e.firstName === 'Qa' && EMPLOYEE_LAST_NAME.test(e.lastName));

  console.log(`Stray users (${strayUsers.length}):`, strayUsers.map((u) => u.userName));
  console.log(`Stray employees (${strayEmps.length}):`, strayEmps.map((e) => `${e.firstName} ${e.lastName}`));

  if (doDelete) {
    if (strayUsers.length) await ctx.delete(`${API_PREFIX}/admin/users`, { data: { ids: strayUsers.map((u) => u.id) } });
    if (strayEmps.length) await ctx.delete(`${API_PREFIX}/pim/employees`, { data: { ids: strayEmps.map((e) => e.empNumber) } });
    console.log('Deleted.');
  }
  await ctx.dispose();
})();
