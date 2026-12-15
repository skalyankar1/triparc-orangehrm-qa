import { test, expect, UserRole } from '../../../src/fixtures/test';
import { SystemUsersPage } from '../../../src/pages/SystemUsersPage';
import { uniqueUsername, VALID_PASSWORD } from '../../../src/data/factories';

// TC-05 / defect D1. Fails on purpose until the defect is fixed.
//
// The users API saves "  jdoe  " exactly as sent. The Add User form trims, and so does the
// duplicate check, but login and search don't. So a user created through the API (imports,
// integrations) can't sign in as "jdoe" and admins searching for "jdoe" can't find them.
//
// What it should do: trim like the UI does, or reject the request. Tagged @known-defect so
// the CI gate skips it but it still runs and reports. Write-up in README.md, "Defect D1".
test(
  'TC-05 User created via API with surrounding spaces can sign in and be found by their trimmed username @p2 @known-defect',
  { annotation: { type: 'defect', description: 'D1: users API does not trim username; login/search become impossible with the visible name' } },
  async ({ page, testData, adminApi, loginAs }) => {
    // Two browser sessions on a slow demo (probe8-slow-resources.log), so give it the extra time.
    test.slow();
    const employee = await testData.employee();
    const username = uniqueUsername('ws');
    const padded = `  ${username}  `;

    const res = await adminApi.createUserRaw({ username: padded, password: VALID_PASSWORD, role: UserRole.ESS, empNumber: employee.empNumber });

    if (res.status() === 422) {
      // Rejecting the padded name is also a fix. Nothing else to check.
      return;
    }
    expect(res.status()).toBe(200);
    const created = (await res.json()).data;
    testData.trackUser(created);

    // Soft assertions so one run shows all three symptoms, not just the first.
    await test.step('API stores the username trimmed, as the UI would', async () => {
      expect.soft(created.userName, 'stored username').toBe(username);
    });

    await test.step('User can sign in with their username as displayed (no spaces)', async () => {
      const userPage = await loginAs(username, VALID_PASSWORD);
      await expect.soft(userPage, 'login with trimmed username').toHaveURL(/\/dashboard\/index$/);
    });

    await test.step('Admin search for the trimmed username finds the account', async () => {
      const users = new SystemUsersPage(page);
      await users.goto();
      await users.searchByUsername(username);
      await expect.soft(users.rows(), 'search results for trimmed username').toHaveCount(1);
    });
  },
);
