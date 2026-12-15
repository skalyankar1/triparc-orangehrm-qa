import { test, expect, UserRole } from '../../../src/fixtures/test';
import { UserFormPage } from '../../../src/pages/SystemUsersPage';
import { AppShell } from '../../../src/pages/AppShell';
import { LoginPage } from '../../../src/pages/LoginPage';
import { toast } from '../../../src/pages/components';
import { API_PREFIX } from '../../../src/api/OrangeHrmApi';

// TC-03: disabling an account (leaver, compromised login) has to cut access straight away,
// not at the next login. Checks the open session and a fresh login.
test('TC-03 Disabling a user ends their active session and blocks new logins @p1 @security', async ({
  page,
  testData,
  adminApi,
  loginAs,
}) => {
  test.slow(); // second browser session + slow demo bundle, see probe8-slow-resources.log
  const ess = await testData.user(UserRole.ESS);
  const essPage = await loginAs(ess.username, ess.password);
  await new AppShell(essPage).expectOnDashboard();

  await test.step('Admin sets the user to Disabled in the Edit User form', async () => {
    const form = new UserFormPage(page);
    await form.gotoEdit(ess.user.id);
    await form.selectOption('Status', 'Disabled');
    const updateCall = page.waitForResponse(
      (r) => r.request().method() === 'PUT' && r.url().endsWith(`${API_PREFIX}/admin/users/${ess.user.id}`),
    );
    await form.save.click();
    expect((await updateCall).status()).toBe(200);
    await expect(toast(page)).toContainText('Successfully Updated');
    expect((await adminApi.getUser(ess.user.id)).status).toBe(false);
  });

  await test.step('The already-open session is rejected by the API', async () => {
    const res = await essPage.request.get(`${API_PREFIX}/pim/employees/${ess.employee.empNumber}/personal-details`);
    expect(res.status()).toBe(401);
  });

  await test.step('The already-open browser tab is sent back to login', async () => {
    await essPage.reload();
    await new LoginPage(essPage).expectOnLoginPage();
  });

  await test.step('A fresh login is refused with an explicit reason', async () => {
    const retry = await loginAs(ess.username, ess.password);
    const login = new LoginPage(retry);
    await expect(login.errorAlert).toHaveText('Account disabled');
    await login.expectOnLoginPage();
  });
});
