# Local testing walkthrough

## Prepare

1. Start the app using [README.md](../README.md) and sign in with your existing administrator account. There are no universal demo credentials in the current seed.
2. Confirm **Local only · SMS off** is visible. Keep it visible throughout these checks. Do not enable provider sending or configure public callbacks for this walkthrough.
3. Create a clearly named **Local Consent Test** client with a unique test number. Use only this test record for fabricated consent evidence; do not change permissions on real clients for testing.
4. Use a separate browser profile/private session for staff tests. Two ordinary tabs share the same cookie session; a private window may share cookies with other private windows in the same browser.

The automated checks already cover provider callbacks and dispatch using isolated adapters. The steps below exercise the local UI without sending SMS.

## Consent checks

| Step | Action | Expected result |
| --- | --- | --- |
| 1 | Create the test client. Refresh Clients. | The record persists and shows **Consent needed**. |
| 2 | Open the client's shield icon. Select **SMS → Grant permission**, a source, collection date/time, and evidence such as “LOCAL TEST ONLY: fabricated permission for this test record.” Check the verification box and select **Record consent**. | Status becomes **SMS enabled**. History records purpose, source, evidence, operator, collection/recording times, and number. |
| 3 | Close the dialog, refresh, then reopen it. | The grant and history persist. “SMS enabled” represents permission; live sending remains off. |
| 4 | Open **Messages → Compose** and choose **Marketing** as the purpose. | The test client is not selectable with only SMS permission. Cancel the composer. |
| 5 | Grant **Marketing** through the shield screen, then reopen Compose with Marketing selected. | The client becomes selectable. A send attempt still returns the local-disabled message and creates no simulated successful send. |
| 6 | Revoke **SMS** permission with an explanation and the current collection time. Enable **Show opted-out** on Clients. | Status becomes **Opted out**. SMS and all purpose-specific permissions are revoked, with history preserved. |
| 7 | Grant SMS again, using a collection time later than the revocation. The date/time input supports seconds. | Status becomes **SMS enabled**, while Marketing and other purposes remain revoked. An older collection time is rejected. |
| 8 | Edit the test client's phone to another unique test number. Reopen the shield screen. | Status becomes **Consent needed**. Current permissions reset; old evidence remains and phone-change entries are added. |

Additional negative checks: a grant requires the confirmation checkbox and at least 10 characters of evidence; granting Marketing before SMS should be rejected. Test these on the test record. The supporting-record source is metadata, not proof that actual permission exists.

New CSV imports begin without recorded permission. Reimporting an existing client must not change its permission or opt-out state. If you test import behavior, use a small test-only report; the importer also updates tax-season fields. Do not import a real client list merely to exercise this check.

STOP/START callbacks, cancellation of pending sends, campaign recipient counts, and dispatch-time checks are covered by the isolated backend suite. Live local mode has no dispatch worker, so these are not simulated through the normal UI. Already submitted provider messages cannot be recalled.

## Account checks

1. Open your account circle → **Account & security**. Create a dedicated test staff account with a test-only email and a password of at least 12 characters. Your administrator session should remain active. New staff receive the USER role.
2. Sign into the test staff account in the separate browser session. It should show password/session controls but no staff administration section.
3. In the staff account, try changing the password with an incorrect current password. Expect rejection. Then enter the correct current password, a different new password, and matching confirmation. Expect sign-out; the old password should fail and the new one should work. New passwords are limited to 72 UTF-8 bytes.
4. To test **Sign out all sessions**, sign into the same test staff account in two independent browser sessions. Select the action in one, then refresh the other. Both should require sign-in. Preserve access to the administrator account in another independent session, or sign back in afterward.
5. As administrator, enter your current password under Staff accounts and select **Create recovery link** for the test staff account. Copy the private link only into the separate test session; do not share it publicly. It should open the reset form.
6. Set a new test-account password through that link. Expect success and revocation of the target account's old sessions. Reusing the same link should fail. Optionally verify the 30-minute expiry or that issuing a replacement invalidates the earlier link.
7. Back as administrator, re-enter your current password and disable the test staff account. Refresh an existing staff session and try a new sign-in. Both should be rejected. Re-enter your administrator password to enable the account again; a new sign-in should then work. Administrator accounts cannot be disabled from this screen.

The administrator password field clears after an account-management action. Recovery is local and administrator-assisted; no recovery email is sent. See [Development and operations](DEVELOPMENT.md#accounts-and-local-recovery) for the trusted-host recovery command if the administrator is locked out.

## Optional login-limit check

1. Use a nonexistent test email, not your administrator email.
2. Submit an incorrect password 11 times within the same 15-minute window.
3. Expect **Too many attempts**. The default account limit is 10 attempts; successful attempts also count. A separate default limit of 100 attempts applies to the client IP.

Limits are fixed-window and persist through backend restarts. Near a window boundary, attempts can fall into two windows, so this manual check may need a fresh window. There is no need to deliberately trigger the IP-wide limit on your working app. The automated suite verifies throttling without locking out real accounts.

## Finish

- Revoke SMS on the test client and leave the test staff account disabled. The Clients delete action is an opt-out, not permanent erasure; test history remains available.
- Hide any displayed recovery link and sign out unused test sessions.
- Keep **Local only · SMS off** visible. These checks should create no provider sends, real delivery receipts, or simulated message successes.
- If something differs, record the step, account role, expected result, and exact error. Do not include passwords or recovery links in reports.
