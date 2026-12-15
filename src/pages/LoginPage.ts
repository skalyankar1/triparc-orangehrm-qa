import { Locator, Page, expect } from '@playwright/test';
import { routes } from '../config/env';

export class LoginPage {
  readonly username: Locator;
  readonly password: Locator;
  readonly submit: Locator;
  /** Banner shown for failed logins, e.g. "Invalid credentials", "Account disabled". */
  readonly errorAlert: Locator;

  constructor(private readonly page: Page) {
    this.username = page.getByPlaceholder('Username');
    this.password = page.getByPlaceholder('Password');
    this.submit = page.getByRole('button', { name: 'Login' });
    this.errorAlert = page.getByRole('alert');
  }

  async goto(): Promise<void> {
    await this.page.goto(routes.login);
    await expect(this.username).toBeVisible();
  }

  /** Submits credentials. Does not assert the outcome: callers decide what success means. */
  async login(username: string, password: string): Promise<void> {
    await this.username.fill(username);
    await this.password.fill(password);
    await this.submit.click();
  }

  async expectOnLoginPage(): Promise<void> {
    await expect(this.page).toHaveURL(/\/auth\/login/);
    await expect(this.submit).toBeVisible();
  }
}
