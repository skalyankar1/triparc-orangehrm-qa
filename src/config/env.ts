// Defaults are the public demo. Override with env vars to run against another instance.
// Using || not ?? because GitHub Actions passes unset secrets as "" rather than undefined.
export const env = {
  baseUrl: process.env.ORANGEHRM_BASE_URL || 'https://opensource-demo.orangehrmlive.com',
  // These are printed on the demo's own login page.
  adminUsername: process.env.ORANGEHRM_ADMIN_USER || 'Admin',
  adminPassword: process.env.ORANGEHRM_ADMIN_PASSWORD || 'admin123',
} as const;

/** Routes relative to baseURL. */
export const routes = {
  login: '/web/index.php/auth/login',
  dashboard: '/web/index.php/dashboard/index',
  systemUsers: '/web/index.php/admin/viewSystemUsers',
  addSystemUser: '/web/index.php/admin/saveSystemUser',
  editSystemUser: (id: number) => `/web/index.php/admin/saveSystemUser/${id}`,
} as const;

/** Storage-state file produced by the auth setup project. */
export const ADMIN_STORAGE_STATE = '.auth/admin.json';
