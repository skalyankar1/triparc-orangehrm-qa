# Part 1: Exploratory testing summary

**Build under test:** OrangeHRM OS 5.9.1, public demo (`opensource-demo.orangehrmlive.com`).
**Focus:** Admin > User Management, and what each role can and cannot do.
**Approach:** I explored the UI by hand and with small scripted probes. The probes call the same REST API (`/web/index.php/api/v2`) that the Vue front end uses, so I could check each control on the server as well as in the UI. Every probe creates its own employee and users and deletes them afterwards. The probe scripts, logs and screenshots are in [`exploration/`](../exploration).

## Areas explored

| Area | What I looked at |
|---|---|
| Role-based access | ESS navigation, ESS opening Admin URLs directly, ESS calling admin APIs (list, read, create, promote self), ESS reading another employee's record |
| Account lifecycle | Disable, demote, delete and terminate a user, both while they have an open session and on a fresh login |
| Add/Edit User form | Required fields, duplicate usernames (case and whitespace), password policy and limits, confirm mismatch, Employee Name autocomplete |
| Self-administration | Admin editing, demoting or deleting their own account, single and bulk |
| Search and filter | Username (exact, case, partial), Employee Name typed but not picked from the suggestions |
| Data integrity | Deleting an employee who owns a user, uniqueness rules on Job Titles and Skills, change-password rules |

## Important observations (working as intended)

- **Server-side RBAC holds.** An ESS session gets `403` on every admin users endpoint, including promoting itself to Admin and creating an Admin. Opening the Admin URLs shows "Credential Required". Requests for another employee's record return `422`, so it doesn't even confirm the record exists.
- **Access is revoked immediately.** When a user is disabled, demoted, deleted, or their employee record is deleted, their open session is killed (`401 Session expired`) and the browser tab goes back to login. A fresh login shows "Account disabled", "Employee is terminated" or "Invalid credentials" as appropriate.
- **The password policy is enforced on the client and the server:** 7 to 64 characters, at least one lower-case letter and at least one number. Usernames are 5 to 40 characters.
- **The uniqueness check is case-insensitive and ignores surrounding whitespace** for usernames, Job Titles and Skills.
- **Username search is exact-match and case-insensitive.** Partial matches return nothing. Probably by design, but it's a usability gap.

## Bugs and issues found

| ID | Finding | Severity | Evidence |
|---|---|---|---|
| **D1** | **The users API saves usernames without trimming spaces.** `"  jdoe  "` is stored as is, but login and search don't trim, so the user can't sign in as `jdoe` ("Invalid credentials") and admins searching for `jdoe` don't find them. The UI form and the duplicate check *do* trim, so the rules are inconsistent. Any API, import or integration that provisions users will hit this. **Automated as TC-05 (failing).** | Medium | `probe3.ts`, TC-05 |
| D2 | **Deleting your own account looks allowed but isn't.** Your own row in the user list shows a delete button and a selectable checkbox. Clicking delete gives "Error: Cannot be deleted" with no confirmation. A bulk delete that includes yourself quietly skips you and still says "Successfully Deleted". | Low (UX / misleading) | `probe6.ts`, `evidence/self-delete.png` |
| D3 | **Change Password accepts the current password as the new one.** | Low | `probe5.log` |
| D4 | **A double space inside a Job Title gets past the duplicate check** (`"X  QA"` alongside `"X QA"`), leaving lookalike entries in the reference data. | Low | `probe5.log` |

## Risks and areas needing further testing

- **R1: an Admin can lock everyone out by changing their own account.** The User Role and Status fields are enabled on an Admin's own edit form, and the API accepts the change. With one Admin left, this would leave nobody able to manage users. **Not verified:** on the shared demo that would mean demoting the main Admin account. It needs an isolated instance.
- **Concurrent edits:** two admins editing the same user. There's no version or ETag on the user `PUT`, so the last save wins. Not tested.
- **Roles beyond Admin and ESS:** the demo has only those two (plus implied Supervisor). Custom roles and data-group permissions are untested.
- **Untrimmed usernames already in the data:** D1 means some accounts may already have stray spaces. They should be audited before any fix changes how logins are matched.
- **Environment:** the demo timed out once on the login page (30s). See `exploration/evidence/instability.log`. The data is shared and other people change it (the Admin user's linked employee name changed between my runs), so nothing in the suite relies on records it didn't create.
