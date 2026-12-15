import { APIRequestContext, APIResponse, expect } from '@playwright/test';

// Small client for the OrangeHRM v2 REST API (the same one the Vue front end calls).
// Used for test setup/cleanup and for checking server state. The behaviour being tested
// still goes through the UI.
export const API_PREFIX = '/web/index.php/api/v2';

export enum UserRole {
  Admin = 1,
  ESS = 2,
}

export interface Employee {
  empNumber: number;
  firstName: string;
  lastName: string;
}

export interface SystemUser {
  id: number;
  userName: string;
  status: boolean;
  userRole: { id: number; name: string };
  employee: Employee;
}

export interface CreateUserInput {
  username: string;
  password: string;
  role: UserRole;
  empNumber: number;
  enabled?: boolean;
}

export class OrangeHrmApi {
  constructor(private readonly request: APIRequestContext) {}

  async createEmployee(firstName: string, lastName: string): Promise<Employee> {
    const res = await this.request.post(`${API_PREFIX}/pim/employees`, {
      data: { firstName, middleName: '', lastName, employeeId: '' },
    });
    return (await this.ok(res, 'create employee')).data;
  }

  async deleteEmployees(empNumbers: number[]): Promise<void> {
    if (!empNumbers.length) return;
    await this.request.delete(`${API_PREFIX}/pim/employees`, { data: { ids: empNumbers } });
  }

  /** Returns the raw response, for tests that care how the API answers (TC-05). */
  createUserRaw(input: CreateUserInput): Promise<APIResponse> {
    return this.request.post(`${API_PREFIX}/admin/users`, {
      data: {
        username: input.username,
        password: input.password,
        status: input.enabled ?? true,
        userRoleId: input.role,
        empNumber: input.empNumber,
      },
    });
  }

  async createUser(input: CreateUserInput): Promise<SystemUser> {
    return (await this.ok(await this.createUserRaw(input), 'create user')).data;
  }

  async getUser(id: number): Promise<SystemUser> {
    return (await this.ok(await this.request.get(`${API_PREFIX}/admin/users/${id}`), 'get user')).data;
  }

  /** Same filter the UI search uses: exact match, case-insensitive. */
  async findUsersByUsername(username: string): Promise<SystemUser[]> {
    const res = await this.request.get(`${API_PREFIX}/admin/users`, {
      params: { limit: 50, offset: 0, username },
    });
    return (await this.ok(res, 'search users')).data;
  }

  /** Cleanup only. Doesn't check the status, so an already-deleted record is fine. */
  async deleteUsers(ids: number[]): Promise<void> {
    if (!ids.length) return;
    await this.request.delete(`${API_PREFIX}/admin/users`, { data: { ids } });
  }

  private async ok(res: APIResponse, action: string) {
    expect(res.status(), `${action} failed: ${await res.text()}`).toBe(200);
    return res.json();
  }
}
