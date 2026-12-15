import { randomBytes } from 'node:crypto';

// Everything the suite creates starts with "qa" plus a random hex suffix, so parallel runs
// don't collide and leftovers are easy to find (scripts/sweep-test-data.ts matches on it).
// Usernames have to be 5-40 chars.
export const TEST_DATA_PREFIX = 'qa';

export function uniqueSuffix(): string {
  return randomBytes(4).toString('hex'); // 8 hex chars
}

export function uniqueUsername(label = 'user'): string {
  return `${TEST_DATA_PREFIX}${label}${uniqueSuffix()}`.slice(0, 30);
}

export function uniqueEmployeeName() {
  return { firstName: 'Qa', lastName: `Auto${uniqueSuffix()}` };
}

/** Meets the policy seen on the demo: 7-64 chars, a lower-case letter and a digit. */
export const VALID_PASSWORD = 'Qa!Pass2026x';
