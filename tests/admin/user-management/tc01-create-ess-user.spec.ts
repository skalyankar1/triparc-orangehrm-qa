import { test, expect, UserRole } from '../../../src/fixtures/test';
import { UserFormPage, SystemUsersPage } from '../../../src/pages/SystemUsersPage';
import { AppShell } from '../../../src/pages/AppShell';
import { toast } from '../../../src/pages/components';
import { API_PREFIX } from '../../../src/api/OrangeHrmApi';
import { uniqueUsername, VALID_PASSWORD } from '../../../src/data/factories';

// TC-01: create an ESS user through the UI, then check the account really works and only
// has ESS access. Steps match docs/TEST_CASES.md.
test('TC-01 Admin creates an ESS user who can then sign in with ESS-only access @p1 @smoke', async ({
  page,
  testData,
  adminApi,
  loginAs,
}) => {
  // Two browser sessions. Each new context downloads the demo's JS bundle again, which took
  // up to ~15s under load (see exploration/evidence/probe8-slow-resources.log).
  test.slow();
  const employee = await testData.employee();
  const employeeName = `${employee.firstName} ${employee.lastName}`;
  const username = uniqueUsername('new');
  testData.trackUsername(username); // created through the UI, so we only know the name

  const form = new UserFormPage(page);

  await test.step('Admin completes and saves the Add User form', async () => {
    await form.gotoAdd();
    await form.selectOption('User Role', 'ESS');
    await form.selectEmployee(employeeName);
    await form.selectOption('Status', 'Enabled');
    await form.fillCredentials(username, VALID_PASSWORD);

    const createCall = page.waitForResponse(
      (r) => r.request().method() === 'POST' && r.url().endsWith(`${API_PREFIX}/admin/users`),
    );
    await form.save.click();
    expect((await createCall).status()).toBe(200);
    await expect(toast(page)).toContainText('Successfully Saved');
    await expect(page).toHaveURL(/\/admin\/viewSystemUsers/);
  });

  await test.step('New user is listed with the role, employee and status that were entered', async () => {
    const users = new SystemUsersPage(page);
    await users.searchByUsername(username);
    await expect(users.rows()).toHaveCount(1);
    // Columns: [select] Username | User Role | Employee Name | Status | [actions]
    await expect(users.rowFor(username).getByRole('cell')).toHaveText(['', username, 'ESS', employeeName, 'Enabled', '']);
  });

  await test.step('Server-side record matches what the UI shows', async () => {
    const [saved] = await adminApi.findUsersByUsername(username);
    expect(saved).toMatchObject({
      userName: username,
      status: true,
      userRole: { id: UserRole.ESS },
      employee: { empNumber: employee.empNumber },
    });
  });

  await test.step('New user can sign in and sees ESS navigation without Admin', async () => {
    const essPage = await loginAs(username, VALID_PASSWORD);
    const shell = new AppShell(essPage);
    await shell.expectOnDashboard();
    // Check My Info first: if the menu hasn't rendered at all, 'no Admin link' would pass on its own.
    await expect(shell.menuItem('My Info')).toBeVisible();
    await expect(shell.menuItem('Admin')).toHaveCount(0);
  });
});
