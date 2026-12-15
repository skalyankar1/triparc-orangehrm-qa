import { test, expect, UserRole } from '../../../src/fixtures/test';
import { AppShell } from '../../../src/pages/AppShell';
import { routes } from '../../../src/config/env';
import { API_PREFIX } from '../../../src/api/OrangeHrmApi';
import { uniqueUsername, VALID_PASSWORD } from '../../../src/data/factories';

// TC-02: an ESS user must be refused everywhere, not just have the menu hidden:
// navigation, direct URL, and the API underneath (including trying to promote themselves).
test('TC-02 ESS user is denied user management in the UI, by direct URL and via the API @p1 @security', async ({
  testData,
  adminApi,
  loginAs,
}) => {
  const ess = await testData.user(UserRole.ESS);
  const essPage = await loginAs(ess.username, ess.password);
  const shell = new AppShell(essPage);
  await shell.expectOnDashboard();

  await test.step('Admin is not offered in the ESS navigation', async () => {
    await expect(shell.menuItem('My Info')).toBeVisible();
    await expect(shell.menuItem('Admin')).toHaveCount(0);
  });

  await test.step('Opening the user list URL directly is refused', async () => {
    await essPage.goto(routes.systemUsers);
    await expect(essPage.getByText('Credential Required')).toBeVisible();
    await expect(essPage.getByRole('table')).toHaveCount(0);
  });

  // essPage.request uses the ESS user's cookies, so these are the same calls anyone could
  // make from devtools with their own session.
  const essApi = essPage.request;
  const escalatedUsername = uniqueUsername('esc');

  await test.step('Admin user APIs reject the ESS session with 403', async () => {
    const list = await essApi.get(`${API_PREFIX}/admin/users`, { params: { limit: 1 } });
    expect(list.status(), 'list users').toBe(403);

    const createAdmin = await essApi.post(`${API_PREFIX}/admin/users`, {
      data: { username: escalatedUsername, password: VALID_PASSWORD, status: true, userRoleId: UserRole.Admin, empNumber: ess.employee.empNumber },
    });
    expect(createAdmin.status(), 'create Admin user').toBe(403);

    const promoteSelf = await essApi.put(`${API_PREFIX}/admin/users/${ess.user.id}`, {
      data: { username: ess.username, password: '', userRoleId: UserRole.Admin, empNumber: ess.employee.empNumber, status: true, changePassword: false },
    });
    expect(promoteSelf.status(), 'promote self to Admin').toBe(403);
  });

  await test.step('Nothing changed server-side', async () => {
    expect((await adminApi.getUser(ess.user.id)).userRole.id).toBe(UserRole.ESS);
    const leaked = await adminApi.findUsersByUsername(escalatedUsername);
    leaked.forEach((u) => testData.trackUser(u)); // cleanup if the control ever regresses
    expect(leaked).toHaveLength(0);
  });
});
