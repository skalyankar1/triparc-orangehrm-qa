# OrangeHRM Admin: user management and role access

My submission for the TripArc QA Lead technical assignment. It covers exploratory testing, test design and a Playwright + TypeScript suite against the public OrangeHRM demo. The focus is Admin user management and what each role can and can't do.

| Deliverable | Where |
|---|---|
| Part 1: Exploratory summary (areas, observations, defects, risks) | [docs/EXPLORATION.md](docs/EXPLORATION.md) |
| Part 2: Five test cases with rationale | [docs/TEST_CASES.md](docs/TEST_CASES.md) |
| Part 3: Automated suite | [tests/](tests), [src/](src) |
| Exploration probes and raw evidence | [exploration/](exploration) |
| CI pipeline (GitHub Actions; runs once the folder is pushed to a GitHub repository) | [.github/workflows/e2e.yml](.github/workflows/e2e.yml) |

Current state: TC-01 to TC-04 pass. TC-05 fails, and that's intended. It pins a real defect, D1 (written up [below](#defect-d1-usernames-are-not-trimmed-by-the-users-api)).

---

## Running the suite

| | |
|---|---|
| **Versions** | Node.js 24.15.0 (pinned in `.nvmrc`; any Node ≥ 20 works), @playwright/test 1.66.0 (exact pin), TypeScript 7.0, Chromium from Playwright 1.66. I developed on Windows 11; CI runs on ubuntu-latest. |
| **Install** | `npm ci` then `npx playwright install chromium` (add `--with-deps` on a fresh Linux machine). |
| **Run full suite** | `npm test` runs all 5 cases plus the auth setup. Expect 5 passed, 1 failed (TC-05), in roughly 1.5 to 3 minutes depending on how the demo is behaving. |
| **Release gate** | `npm run test:gate` runs everything except `@known-defect`. This should be green. |
| **Defects only** | `npm run test:defects` |
| **Headless / headed** | Headless by default, at a fixed 1280x720 viewport. Headed: `npm run test:headed` (opens a maximized window). Interactive: `npm run test:ui`. |
| **One case / subset** | `npx playwright test tc03`, or `npx playwright test --grep @security` |
| **Report** | `npm run report` opens the HTML report. Failures keep a trace, a screenshot and a video. |
| **Typecheck** | `npm run typecheck` |
| **Leftover data** | `npm run sweep` lists records left behind by an aborted run; `npm run sweep -- --delete` removes them. |
| **Other environment** | Set `ORANGEHRM_BASE_URL`, `ORANGEHRM_ADMIN_USER` and `ORANGEHRM_ADMIN_PASSWORD`. Without them it uses the public demo and its published credentials. |

### Known limitations and assumptions
- It's a shared public demo. Other people change its data, and it can be slow or briefly down. I hit one 30-second timeout on the login page while exploring (`exploration/evidence/instability.log`). The suite only relies on data it creates itself. Timeouts are generous but there are no retries locally, so instability shows up rather than being hidden. CI allows one retry, and Playwright marks a test that passes on retry as flaky, not passed.
- The demo's speed swings a lot. On 13 December the login page loaded in about 1 second in the morning and 15+ seconds later in the day, sometimes timing out at 60. I measured where the time went: `chunk-vendors.js` alone took 13 seconds to download (`exploration/evidence/probe8-slow-resources.log`), and every new browser session fetches it again. So the tests that open more than one session (TC-01, TC-03, TC-05) call `test.slow()`, which triples the 90-second limit, with a comment explaining why. I didn't raise the global timeout instead, because that would also hide genuine hangs.
- Every test depends on the `Admin / admin123` account. If someone changes that password or disables the account, everything fails at setup, and the error makes that clear.
- Chromium only. The risk in this area is server-side authorisation, not rendering, so more browsers would add run time without finding more bugs. Adding one is a single project entry in `playwright.config.ts`.
- 3 workers locally and 2 in CI, on purpose. We're guests on a shared instance.
- The demo build (OrangeHRM OS 5.9.1) can change without notice. Validation messages are asserted word for word, so a copy change will fail TC-04. I'm fine with that: the message is part of the expected behaviour.

---

## Project structure

```
src/
  config/env.ts            base URL, credentials, routes, all overridable through env vars
  api/OrangeHrmApi.ts      typed client over the REST API the UI itself uses
  data/factories.ts        unique, recognisable test data (qa… / "Qa Auto…")
  fixtures/test.ts         adminApi, testData (auto-cleanup), loginAs (isolated sessions)
  pages/                   page objects: LoginPage, AppShell, SystemUsersPage, UserFormPage
    components.ts          formField(): the one place that knows OrangeHRM's form markup
tests/
  auth.setup.ts            logs in as Admin once and saves the session
  admin/user-management/   one spec per test case, named tcNN-<behaviour>.spec.ts
scripts/sweep-test-data.ts safety net for aborted runs
exploration/               the Part 1 probes, logs and screenshots (not part of the suite)
docs/                      Part 1 and Part 2 write-ups
```

Some notes on the choices behind it:

- Each layer has one job. Tests describe behaviour, page objects own locators and waits, the API client owns endpoints and payloads, and config owns the environment. A UI change means fixing a page object; an endpoint change means fixing the API client.
- Setup goes through the API, the behaviour under test goes through the UI, and the result is checked in both. Creating an employee through the UI takes around 20 seconds and drags in PIM, which is out of scope. Through the API it's about a second and always the same. Checking server state through the API as well catches the case where the UI says "saved" but the server disagrees.
- Fixtures instead of base classes. `testData` gives each test its own factory that records what it creates and deletes it afterwards, even when the test fails. No test shares records with another, so any order, any subset and parallel runs all work.
- One spec per case, with the ID in the title, so `TC-0N` in the report maps straight back to `docs/TEST_CASES.md`. The `test.step` blocks follow the documented steps, so a failure in the report reads like the test case.
- Selection is by tag rather than folder: `@p1`, `@security`, `@validation`, `@smoke` and `@known-defect`. CI uses `@known-defect` to separate "blocks the release" from "known, reported and tracked".

## Locators

In order of preference:
1. Role plus accessible name, e.g. `getByRole('button', { name: 'Save' })`, `getByRole('row')`, `getByRole('cell', { name })`, `getByRole('option', { name })`, and the side menu as `getByRole('navigation', { name: 'Sidepanel' })`. These track what users see and what assistive tech exposes, so they survive CSS and layout changes.
2. Placeholder or visible text, where that's all a user has to go on. The login form has placeholders but no labels, and messages like "Credential Required" and "Already exists" are plain text.
3. One class-based fallback, kept in one place. OrangeHRM's form labels aren't linked to their inputs (no `for`/`id`, no `aria-labelledby`). I confirmed this with `exploration/dom-check.ts`: `getByLabel()` finds nothing. So `formField(label)` finds the `.oxd-input-group` containing the exact label text. Every form locator goes through that function, so if OrangeHRM ever fixes the labels it becomes `getByLabel(label)` in one place. The missing association is also an accessibility finding in itself.

Things I stayed away from: XPath, nth-child or index positions (rows are found by username), the generated `data-v-*` attributes, and any text that changes between runs.

## Waiting and timing

- There are no fixed sleeps in the suite. Everything waits on web-first assertions (`toHaveText`, `toHaveURL`, `toHaveCount`) or on a specific network response.
- Searches wait for their own response. During exploration one probe read "(18) Records Found" from the previous, unfiltered list, because `networkidle` had settled before the filtered search came back. `SystemUsersPage.searchByUsername()` now waits for the response whose URL has that exact `username` filter.
- The edit form loads its data asynchronously, so `gotoEdit()` waits until Username has a value before typing anything. Otherwise a late response can overwrite what the test entered.
- The "Already exists" check needs a server round trip. `toHaveText` just waits for it.
- TC-04 needs to show that nothing was submitted. It records create requests from the start of the test and asserts there were none, rather than relying on the URL staying the same.

## Authentication across tests

- Admin logs in once, through the real login form, in a `setup` project. The session is saved to `.auth/admin.json` (created at run time and never shipped), so every test starts signed in as Admin in both the browser and `adminApi`. That keeps the shared login form out of every test's critical path, which is quicker and easier on the demo.
- Other roles log in per test, through the UI, in a fresh browser context (`loginAs`). Their accounts are created by the test, so there's no session to reuse anyway. It also makes the login a real step: in TC-01 and TC-05 the login is the thing being checked.
- Tests never touch the shared Admin account. Changing it would break other tests and other people using the demo. When a test needs to disable or demote someone, it creates a throwaway user.

## What I didn't automate

| Not automated | Why |
|---|---|
| R1: the last Admin demoting or disabling themselves | Proving the lockout on the shared demo means demoting its main Admin, which would break the demo for everyone. It needs an isolated instance (there's a Docker image). It's written up as a risk. |
| D2 to D4 (self-delete UX, reusing the same password, Job Title spacing) | Lower impact than the five I chose. They're documented with evidence and would be quick to add. |
| Login, Add Employee, PIM | Out of scope apart from setup, per the brief. |
| Sorting, pagination, every column filter | Low risk and expensive to maintain at E2E level. I'd cover these with component or API tests. |
| Every password rule combination | The rules are exercised once through the UI (TC-04). The full matrix belongs at API level, where it's cheap. |
| Cross-browser, mobile, visual | The risk is in server authorisation, not rendering (see limitations). |

## Scaling to three product platforms and 5+ contributors

- A monorepo with a shared core. `packages/core` would hold the fixtures, the data-factory pattern, the cleanup contract, reporters and lint rules. Each platform gets a `packages/<platform>` with its own page objects, API client and specs, and one Playwright project per platform and environment. People learn one pattern and use it everywhere.
- Ownership and review: a `CODEOWNERS` entry per platform folder, a PR template that asks which case and risk the change covers (with a link to the test case), and ESLint with `eslint-plugin-playwright` (no `waitForTimeout`, no `page.$`, no focused tests) plus typecheck on every PR.
- Test data as a service. The `testData` fixture becomes the only way to create data, backed by each platform's API, with cleanup built in. The `sweep` script runs nightly against every environment.
- Tiered runs: `@smoke` on every PR (a few minutes), full regression on merge and nightly, sharded with `--shard` and merged blob reports. `@known-defect` tests report but don't block, each linked to a ticket, and CI flags any that start passing so the tag gets removed.
- Ask product teams for stable hooks: accessible names first, `data-testid` where roles don't work. For OrangeHRM, fixing label association would remove our only class-based locator.
- Track flakiness per spec (retried-then-passed counts). Anything flaky more than about 2% of the time gets fixed, not retried.

## Defect D1: usernames are not trimmed by the users API

| | |
|---|---|
| **Severity / priority** | Medium / P2 |
| **Where** | `POST /web/index.php/api/v2/admin/users` (and `PUT` with a username) |
| **Steps** | 1. As Admin, `POST` a user with `username: "  jdoe  "` and a valid password, role and employee. 2. Sign in as `jdoe`. 3. In Admin > User Management, search Username = `jdoe`. |
| **Expected** | The username is stored as `jdoe`, the same normalisation the UI form already does (or the request is rejected), so login and search work with the name the user knows. |
| **Actual** | Stored as `"  jdoe  "`. Logging in as `jdoe` gives "Invalid credentials". Searching for `jdoe` gives "No Records Found". The account only works if the spaces are typed exactly. |
| **Why it matters** | At scale, users are provisioned through imports and HRIS or SSO integrations, not the form, so this is the path most real accounts take. The product is also inconsistent with itself: the UI trims and the duplicate check trims, but storage, login and search don't. The user is locked out and invisible to the admins who'd be asked to help. |
| **Test** | `tests/admin/user-management/tc05-username-whitespace.defect.spec.ts`, tagged `@known-defect`. Soft assertions mean one run reports all three symptoms. A 422 rejection is treated as an acceptable fix. |

## Things I found outside the brief

- Defects outside the role-access focus: D2 (self-delete is offered, and the success message is misleading), D3 (the new password can be the same as the current one), D4 (the Job Title duplicate check misses internal whitespace). Details in [docs/EXPLORATION.md](docs/EXPLORATION.md).
- Accessibility: form labels aren't linked to their inputs anywhere in Admin, and the custom dropdowns aren't ARIA comboboxes, so screen-reader users can't tell which field is which. It's also why plain `getByLabel()` doesn't work.
- Session revocation is solid. Disabling, demoting, deleting or terminating a user kills their open sessions immediately. That's worth keeping as a regression test (TC-03).
- The update API needs `password: ""` even when the password isn't changing. Anyone integrating with it will trip over this, and it nearly gave me a false security bug (see the AI section).
- The demo drifts. Someone renamed the Admin account's linked employee between my runs, which is why no test asserts on data it didn't create.
- Uniqueness and search are case-insensitive but exact-match only, so an admin searching "jdo" for "jdoe" gets nothing. Not a defect, but a usability gap I'd raise with product.