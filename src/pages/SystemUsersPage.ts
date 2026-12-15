import { Locator, Page, expect } from '@playwright/test';
import { routes } from '../config/env';
import { formField } from './components';
import { API_PREFIX } from '../api/OrangeHrmApi';

/** Admin > User Management > Users (the "System Users" list and filter). */
export class SystemUsersPage {
  readonly addButton: Locator;
  readonly searchButton: Locator;
  readonly table: Locator;
  readonly recordsFound: Locator;

  constructor(private readonly page: Page) {
    this.addButton = page.getByRole('button', { name: 'Add' });
    this.searchButton = page.getByRole('button', { name: 'Search' });
    this.table = page.getByRole('table');
    this.recordsFound = page.getByText(/\(\d+\) Records? Found|No Records Found/);
  }

  async goto(): Promise<void> {
    await this.page.goto(routes.systemUsers);
    // The "Records Found" text only shows once the first (unfiltered) list has loaded. Wait for
    // it so a slow first response can't land on top of our search results.
    await expect(this.recordsFound).toBeVisible({ timeout: 45_000 });
  }

  // Waits for the response to this particular search. networkidle wasn't enough: while exploring
  // I read the count from the previous, unfiltered list.
  async searchByUsername(username: string): Promise<void> {
    await formField(this.page, 'Username').locator('input').fill(username);
    const results = this.waitForUserList((url) => url.searchParams.get('username') === username);
    await this.searchButton.click();
    await results;
  }

  /** Data rows (excludes the header row). */
  rows(): Locator {
    return this.table.getByRole('row').filter({ has: this.page.getByRole('cell') });
  }

  rowFor(username: string): Locator {
    return this.rows().filter({ has: this.page.getByRole('cell', { name: username, exact: true }) });
  }

  private waitForUserList(match: (url: URL) => boolean = () => true) {
    return this.page.waitForResponse((res) => {
      if (res.request().method() !== 'GET') return false;
      const url = new URL(res.url());
      return url.pathname.endsWith(`${API_PREFIX}/admin/users`) && match(url);
    });
  }
}

/** Admin > User Management > Add / Edit User form. */
export class UserFormPage {
  readonly save: Locator;

  constructor(private readonly page: Page) {
    this.save = page.getByRole('button', { name: 'Save' });
  }

  async gotoAdd(): Promise<void> {
    await this.page.goto(routes.addSystemUser);
    await expect(this.page.getByRole('heading', { name: 'Add User' })).toBeVisible();
  }

  async gotoEdit(userId: number): Promise<void> {
    await this.page.goto(routes.editSystemUser(userId));
    await expect(this.page.getByRole('heading', { name: 'Edit User' })).toBeVisible();
    // The form fills in asynchronously. If we type before it does, our input gets overwritten.
    await expect(this.field('Username').locator('input')).not.toHaveValue('');
  }

  field(label: string): Locator {
    return formField(this.page, label);
  }

  async selectOption(label: 'User Role' | 'Status', option: string): Promise<void> {
    await this.field(label).locator('.oxd-select-text').click();
    await this.page.getByRole('option', { name: option, exact: true }).click();
    await expect(this.field(label).locator('.oxd-select-text-input')).toHaveText(option);
  }

  /** Employee Name is an autocomplete: type, then click the matching suggestion. */
  async selectEmployee(fullName: string): Promise<void> {
    await this.field('Employee Name').locator('input').fill(fullName);
    await this.page.getByRole('option', { name: fullName }).click();
  }

  async fillCredentials(username: string, password: string, confirm = password): Promise<void> {
    await this.field('Username').locator('input').fill(username);
    await this.field('Password').locator('input').fill(password);
    await this.field('Confirm Password').locator('input').fill(confirm);
  }

  error(label: string): Locator {
    return this.field(label).locator('.oxd-input-field-error-message');
  }
}
