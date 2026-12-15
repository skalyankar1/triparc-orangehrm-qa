# Part 2: Test case design

## How I picked the five cases

Admin user management comes down to who can do what, and whether that changes when an admin says so. I picked five cases that each look at a different way that can go wrong:

| Case | What it covers | Type |
|---|---|---|
| TC-01 | Granting access: creating an account works and gives the right access | Positive, end to end |
| TC-02 | Refusing access: ESS can't reach admin functions at any layer | Negative, security |
| TC-03 | Removing access: disabling a user takes effect straight away | Security, lifecycle |
| TC-04 | Input integrity: uniqueness and password policy | Negative, validation |
| TC-05 | Known defect D1: consistent identity handling | Defect, regression guard |

**What I left out, and why:**
- **Login:** it's in scope only as setup, and every case already exercises it.
- **Sorting and pagination:** low risk.
- **Edit username:** the same rules as create.
- **D2 to D4:** lower impact; they're in the exploration notes.
- **R1 (an Admin locking everyone out):** needs an isolated instance.

Each test creates its own data, so none of them depends on what other people have done on the shared demo.

---

## TC-01: Admin creates an ESS user who can then sign in with ESS-only access

| Field | |
|---|---|
| **Objective** | Prove the main provisioning flow works end to end: the UI saves the user with the attributes entered, they're listed correctly, and the account signs in with the right (limited) access. |
| **Preconditions** | Signed in as an Admin. An employee with no system user exists (the test creates one through the API). |
| **Test data** | Employee `Qa Auto<random>`; username `qanew<random>`; password `Qa!Pass2026x`; role ESS; status Enabled. |
| **Steps** | 1. Open Admin > User Management > Add.<br>2. Pick User Role **ESS**, pick the employee from the Employee Name suggestions, and set Status to **Enabled**.<br>3. Enter the username, password and the same confirmation, then click **Save**.<br>4. On the System Users list, search Username = the new username.<br>5. In a separate browser session, sign in with the new credentials. |
| **Expected result** | Step 3: the create request returns 200, a "Successfully Saved" toast appears, and you're returned to the users list.<br>Step 4: exactly one row: username, **ESS**, the employee's name, **Enabled**. The server record has the same values.<br>Step 5: the new user lands on the Dashboard, the side menu shows **My Info**, and the side menu has no **Admin** entry. |
| **Priority** | P1 |
| **Rationale** | If this flow breaks, no one can be onboarded. The test checks the outcome a business user cares about (a working account with the right access), not just that a form saved. It also catches a "silently saved with the wrong role" regression, which is a security problem. |

## TC-02: ESS user is denied user management in the UI, by direct URL and via the API

| Field | |
|---|---|
| **Objective** | Prove a lower-privilege user can't view or change system users, and can't promote themselves, by any route. |
| **Preconditions** | An ESS user exists and is signed in (created by the test). |
| **Test data** | ESS user `qaess<random>`; an attempted new Admin username `qaesc<random>`. |
| **Steps** | 1. Sign in as the ESS user.<br>2. Check the side menu.<br>3. Open `/admin/viewSystemUsers` directly.<br>4. Using the same session, call `GET /api/v2/admin/users`.<br>5. `POST /api/v2/admin/users` to create an Admin user.<br>6. `PUT /api/v2/admin/users/{ownId}` to set your own role to Admin.<br>7. As Admin, read the ESS user's record and search for the attempted username. |
| **Expected result** | Step 2: **My Info** is shown and **Admin** is not.<br>Step 3: "Credential Required" is shown and the users table isn't rendered.<br>Steps 4 to 6: each returns **403**.<br>Step 7: the role is still ESS and no `qaesc…` user exists. |
| **Priority** | P1 |
| **Rationale** | A hidden menu item doesn't stop anyone. The real risk is privilege escalation, and the API calls in steps 4 to 6 are what a curious employee could make from their browser's developer tools with their own valid session. Step 7 makes sure a "403 but it saved anyway" bug is caught too. |

## TC-03: Disabling a user ends their active session and blocks new logins

| Field | |
|---|---|
| **Objective** | Prove that disabling an account takes effect straight away, not at the user's next login. |
| **Preconditions** | An ESS user exists and is signed in, in a separate browser session. |
| **Test data** | ESS user `qaess<random>`. |
| **Steps** | 1. ESS user signs in (session A).<br>2. Admin opens Edit User for that user, sets Status to **Disabled**, and clicks **Save**.<br>3. Session A calls an authenticated API (its own personal details).<br>4. Session A reloads the page.<br>5. A new session tries to sign in with the same credentials. |
| **Expected result** | Step 2: the update returns 200, a "Successfully Updated" toast appears, and the server shows status disabled.<br>Step 3: **401**.<br>Step 4: redirected to the login page.<br>Step 5: the login page shows **"Account disabled"** and stays on login. |
| **Priority** | P1 |
| **Rationale** | Disabling is what admins do when someone leaves or an account is compromised. If an open session survived it, a disabled user could keep working until they logged out. During exploration I nearly recorded exactly that as a bug; it turned out my request was malformed. That near-miss is why the test checks both the live session and a fresh login. |

## TC-04: Add User rejects a duplicate username in any case and passwords that break policy

| Field | |
|---|---|
| **Objective** | Prove the form enforces username uniqueness (ignoring case) and the password policy with clear messages, and that an invalid form never reaches the server. |
| **Preconditions** | Signed in as Admin. A user created by the test exists (the duplicate target). |
| **Test data** | Existing username `qaess<random>`, re-entered in UPPER CASE. Passwords `abc1` (too short), `abcdefgh` (no number), `12345678` (no letter); a valid password with a different confirmation. |
| **Steps** | 1. Open Add User; pick a role, an employee and a status.<br>2. Enter the existing username in upper case.<br>3. Enter each invalid password in turn.<br>4. Enter a valid password with a confirmation that doesn't match.<br>5. Click **Save**.<br>6. As Admin, search for the existing username. |
| **Expected result** | Step 2: "Already exists".<br>Step 3, in order: "Should have at least 7 characters", "Your password must contain minimum 1 number", "Your password must contain minimum 1 lower-case letter".<br>Step 4: no password error; Confirm Password shows "Passwords do not match".<br>Step 5: the errors stay, you remain on the form, and **no create request is sent**.<br>Step 6: only the original user exists. |
| **Priority** | P2 |
| **Rationale** | Two users whose names differ only in case cause audit and login confusion, and weak passwords are a direct security risk. I grouped the rules into one test because they share one form and one setup, so separate tests would mean five slow logins for no extra coverage. Each rule is a named step so a failure says which rule broke. |

## TC-05: User created via the API with surrounding spaces can sign in and be found by their trimmed username (known defect D1)

| Field | |
|---|---|
| **Objective** | Pin the expected contract: usernames are trimmed consistently, so the stored name, login and search all agree. **Currently fails because of defect D1.** |
| **Preconditions** | Signed in as Admin. An employee with no user exists (created by the test). |
| **Test data** | Username `"  qaws<random>  "` (two leading and two trailing spaces); a valid password. |
| **Steps** | 1. As Admin, create an ESS user through `POST /api/v2/admin/users` with the padded username.<br>2. Read the stored username from the response.<br>3. In a new session, sign in with the **trimmed** username.<br>4. As Admin, search the System Users list for the trimmed username. |
| **Expected result** | Either the API rejects the input (422), which is an acceptable fix, or:<br>Step 2: the stored username equals the trimmed value.<br>Step 3: the user lands on the Dashboard.<br>Step 4: exactly one row is found. |
| **Actual (defect)** | Step 2: stored as `"  qaws…  "`. Step 3: "Invalid credentials". Step 4: no records found. |
| **Priority** | P2 (Medium severity; no data loss, but a provisioned user is locked out and invisible to admins) |
| **Rationale** | Of the defects I found, this one has the biggest impact and reproduces every time. It hits imports and HRIS or SSO integrations, which is exactly where usernames come from at scale. It also shows the UI rules and the API rules disagree, so the API needs its own tests. All three symptoms use soft assertions, so one run reports the whole problem. |
