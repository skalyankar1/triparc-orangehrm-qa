import { test as base, expect, Browser, Page, APIRequestContext } from '@playwright/test';
import { env, ADMIN_STORAGE_STATE } from '../config/env';
import { OrangeHrmApi, UserRole, Employee, SystemUser } from '../api/OrangeHrmApi';
import { uniqueEmployeeName, uniqueUsername, VALID_PASSWORD } from '../data/factories';
import { LoginPage } from '../pages/LoginPage';

/** Creates data for one test and deletes all of it afterwards, pass or fail. */
export class TestData {
  private userIds: number[] = [];
  private usernames: string[] = [];
  private empNumbers: number[] = [];

  constructor(private readonly api: OrangeHrmApi) {}

  async employee(): Promise<Employee> {
    const { firstName, lastName } = uniqueEmployeeName();
    const emp = await this.api.createEmployee(firstName, lastName);
    this.empNumbers.push(emp.empNumber);
    return emp;
  }

  /** Creates an employee plus a system user for it, ready to log in. */
  async user(role: UserRole = UserRole.ESS, opts: { username?: string } = {}) {
    const employee = await this.employee();
    const username = opts.username ?? uniqueUsername(role === UserRole.Admin ? 'adm' : 'ess');
    const user = await this.api.createUser({ username, password: VALID_PASSWORD, role, empNumber: employee.empNumber });
    this.userIds.push(user.id);
    return { user, username, password: VALID_PASSWORD, employee };
  }

  /** For users created some other way, so cleanup still removes them. */
  trackUser(user: SystemUser | { id: number }): void {
    this.userIds.push(user.id);
  }

  /** When the test only knows the username (created through the UI). */
  trackUsername(username: string): void {
    this.usernames.push(username);
  }

  async cleanup(): Promise<void> {
    for (const name of this.usernames) {
      const found = await this.api.findUsersByUsername(name).catch(() => []);
      this.userIds.push(...found.map((u) => u.id));
    }
    await this.api.deleteUsers([...new Set(this.userIds)]);
    // Deleting an employee also deletes its user (seen in probe5), so this catches any
    // user whose id we never got.
    await this.api.deleteEmployees(this.empNumbers);
  }
}

type Fixtures = {
  /** API client authenticated as the demo Admin (shares the setup project's session). */
  adminApi: OrangeHrmApi;
  testData: TestData;
  /** Opens an isolated browser context and logs in through the UI as the given user. */
  loginAs: (username: string, password: string) => Promise<Page>;
};

export const test = base.extend<Fixtures>({
  adminApi: async ({ playwright }, use) => {
    const ctx: APIRequestContext = await playwright.request.newContext({
      baseURL: env.baseUrl,
      storageState: ADMIN_STORAGE_STATE,
    });
    await use(new OrangeHrmApi(ctx));
    await ctx.dispose();
  },

  testData: async ({ adminApi }, use) => {
    const data = new TestData(adminApi);
    await use(data);
    await data.cleanup();
  },

  loginAs: async ({ browser }, use) => {
    const contexts: Awaited<ReturnType<Browser['newContext']>>[] = [];
    await use(async (username, password) => {
      // New context without the Admin storage state, i.e. a separate login.
      const ctx = await browser.newContext({
        baseURL: env.baseUrl,
        storageState: undefined,
        // browser.newContext() doesn't pick up the project's viewport, so match it here.
        ...(process.env.PW_MAXIMIZE === '1' ? { viewport: null } : {}),
      });
      contexts.push(ctx);
      const page = await ctx.newPage();
      const login = new LoginPage(page);
      await login.goto();
      await login.login(username, password);
      return page;
    });
    await Promise.all(contexts.map((c) => c.close()));
  },
});

export { expect, UserRole };
