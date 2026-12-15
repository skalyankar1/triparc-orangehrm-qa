import { test, expect, UserRole } from '../../../src/fixtures/test';
import { UserFormPage } from '../../../src/pages/SystemUsersPage';
import { API_PREFIX } from '../../../src/api/OrangeHrmApi';
import { VALID_PASSWORD } from '../../../src/data/factories';

// TC-04: duplicate username (different case) and password policy on the Add User form.
// I confirmed the rules against the UI and the API while exploring (probe4). Here we pin the
// UI messages and check that an invalid form never sends a create request.
const passwordRules = [
  { password: 'abc1', message: 'Should have at least 7 characters' },
  { password: 'abcdefgh', message: 'Your password must contain minimum 1 number' },
  { password: '12345678', message: 'Your password must contain minimum 1 lower-case letter' },
];

test('TC-04 Add User rejects a duplicate username in any case and passwords that break policy @p2 @validation', async ({
  page,
  testData,
  adminApi,
}) => {
  // Use our own user as the duplicate target, not something that happens to exist on the demo.
  const existing = await testData.user(UserRole.ESS);
  const employee = await testData.employee();
  const form = new UserFormPage(page);

  const createCalls: string[] = [];
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.url().endsWith(`${API_PREFIX}/admin/users`)) createCalls.push(r.url());
  });

  await form.gotoAdd();
  await form.selectOption('User Role', 'ESS');
  await form.selectEmployee(`${employee.firstName} ${employee.lastName}`);
  await form.selectOption('Status', 'Enabled');

  await test.step('Username differing from an existing one only by case is flagged', async () => {
    await form.field('Username').locator('input').fill(existing.username.toUpperCase());
    // This check goes to the server; toHaveText waits for it.
    await expect(form.error('Username')).toHaveText('Already exists');
  });

  for (const rule of passwordRules) {
    await test.step(`Password "${rule.password}" is rejected: ${rule.message}`, async () => {
      await form.field('Password').locator('input').fill(rule.password);
      await expect(form.error('Password')).toHaveText(rule.message);
    });
  }

  await test.step('Mismatched confirmation is flagged', async () => {
    await form.field('Password').locator('input').fill(VALID_PASSWORD);
    await expect(form.error('Password')).toHaveCount(0);
    await form.field('Confirm Password').locator('input').fill(`${VALID_PASSWORD}x`);
    await expect(form.error('Confirm Password')).toHaveText('Passwords do not match');
  });

  await test.step('Saving the invalid form submits nothing and creates nothing', async () => {
    await form.save.click();
    await expect(form.error('Username')).toHaveText('Already exists');
    await expect(form.error('Confirm Password')).toHaveText('Passwords do not match');
    await expect(page).toHaveURL(/\/admin\/saveSystemUser$/);
    expect(createCalls, 'no create request should be sent').toHaveLength(0);

    const matches = await adminApi.findUsersByUsername(existing.username);
    expect(matches.map((u) => u.id)).toEqual([existing.user.id]);
  });
});
