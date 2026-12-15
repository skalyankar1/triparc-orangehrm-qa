import { Locator, Page, expect } from '@playwright/test';
import { routes } from '../config/env';

/** The authenticated chrome around every page: side menu, header. */
export class AppShell {
  readonly sideMenu: Locator;

  constructor(private readonly page: Page) {
    // Scoped to the side panel: the page also contains other navigation landmarks
    // (e.g. topbar tabs) whose links would otherwise pollute menu assertions.
    this.sideMenu = page.getByRole('navigation', { name: 'Sidepanel' });
  }

  menuItem(name: string): Locator {
    return this.sideMenu.getByRole('link', { name, exact: true });
  }

  async expectOnDashboard(): Promise<void> {
    await expect(this.page).toHaveURL(new RegExp(`${routes.dashboard}$`));
    await expect(this.page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  }
}
