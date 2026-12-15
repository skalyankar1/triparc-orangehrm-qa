import { Locator, Page } from '@playwright/test';

// OrangeHRM's labels aren't tied to their inputs (no for/id, no aria-labelledby), so
// getByLabel() finds nothing. Next best is the visible label text: find the input group
// that contains it. This is the only place that knows about .oxd-input-group, so if the
// labels ever get fixed this can just become scope.getByLabel(label).
export function formField(scope: Page | Locator, label: string): Locator {
  return scope
    .locator('.oxd-input-group')
    .filter({ has: scope.locator('label').getByText(label, { exact: true }) });
}

/** Success/error toasts. They have no ARIA role, so we use the class. */
export function toast(page: Page): Locator {
  return page.locator('.oxd-toast');
}
