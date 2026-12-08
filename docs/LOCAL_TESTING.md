# Local testing walkthrough

The [completed manual results](#manual-results-december-8-2026) record the user-confirmed local run. The instructions below remain reusable for future regression checks.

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
5. As administrator, enter your current password under Staff accounts, click **Verify password**, and select **Create recovery link** for the test staff account. Copy the private link only into the separate test session; do not share it publicly. It should open the reset form.
6. Set a new test-account password through that link. Expect success and revocation of the target account's old sessions. Reusing the same link should fail. Optionally verify the 30-minute expiry or that issuing a replacement invalidates the earlier link.
7. Back as administrator, re-enter your current password, click **Verify password**, and disable the test staff account. Refresh an existing staff session and try a new sign-in. Both should be rejected. Re-enter your administrator password and click **Verify password** to enable the account again; a new sign-in should then work. Administrator accounts cannot be disabled from this screen.

Account controls stay locked until you enter your administrator password and click **Verify password**. A verified message appears beside the button. The password field clears and the controls lock again after an account-management action. Recovery is local and administrator-assisted; no recovery email is sent. See [Development and operations](DEVELOPMENT.md#accounts-and-local-recovery) for the trusted-host recovery command if the administrator is locked out.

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


## Manual results: December 8, 2026

**Result:** The user confirmed the consent and account checks below during the guided local walkthrough. These are manual acceptance results reported in chat, separate from the automated tests recorded in [PROGRESS.md](PROGRESS.md#verification-and-data-preservation). The header continued to show **Local only · SMS off**; no live-provider setup or live sending was enabled.

### Consent results

| Check | User-confirmed result |
| --- | --- |
| New test client | **Local Consent Test** starts with **Consent needed**, all four purposes **Not recorded**, and no history. |
| SMS grant and persistence | SMS becomes **Granted**; the client shows **SMS enabled** after refresh, the grant remains in history, and other purposes remain **Not recorded**. |
| Separate Marketing permission | The test client is excluded from Marketing recipients with SMS alone, then becomes selectable after a Marketing grant. Opening its ordinary conversation remains allowed. |
| Revocation and history | Revoking SMS also revokes Marketing, with revocation entries retained. The client appears as **Opted out** when **Show opted-out** is enabled. |
| SMS re-grant | A new SMS grant restores SMS without restoring Marketing. |
| Phone change | Changing the number resets all four purposes to **Not recorded**, shows **Consent needed**, and retains earlier history with phone-change entries. |
| Sending without permission | In the ordinary conversation, Send stays disabled with the notice to record SMS permission. The test draft is cleared. |
| Grant order | Marketing without SMS is rejected with **Record SMS permission first**, and no grant is added. |
| Required evidence | Evidence shorter than 10 characters is rejected without changing permission or history. |
| Required confirmation | An unchecked verification box blocks the grant without changing permission or history. |
| Revocation chronology | A grant collected before the last revocation is rejected with **New permission must be collected after the last revocation**; SMS remains revoked and no grant is added. |

### Account results

| Check | User-confirmed result |
| --- | --- |
| Staff creation | The test account appears as **USER · Active** while the administrator remains signed in. |
| Account dropdown fix | The user initially cannot select dropdown actions in the staff session. After the focus-handling fix and refresh, the user confirms the menu works and continues the password tests. |
| Incorrect current password | Password change is rejected with **Current password is incorrect**; the staff session stays signed in. |
| Valid password change | The staff account is signed out to the login page. The old password fails and the new password succeeds. |
| Sign out all sessions | Two independent staff browser sessions both require sign-in after the action; the separate administrator session remains usable. |
| Administrator verification usability | The user identifies the hidden dependency between the password field and disabled controls. The explicit **Verify password** button and locked/verified feedback are added; the user verifies the password and obtains a private recovery link for the test account. |
| Local recovery | The private link works without a real email inbox and successfully resets the test account's password. |
| Single-use link | Reusing the same recovery link is rejected with **Invalid or expired recovery link**. |
| Recovered credentials | The pre-recovery password fails; the password from the successful recovery signs in. |
| Disable account | The administrator sees **Disabled**; refreshing an existing staff session requires sign-in, and a new login with the correct password is rejected. |
| Re-enable account | The account returns to **Active** and signs in with the recovered password. |
| Login throttling | The eleventh login attempt for a nonexistent email receives **Too many attempts**. |

### Cleanup and limits of this run

The user confirms the test staff account is left **Disabled**, the test sessions are closed, and **Local only · SMS off** remains visible. Earlier in the walkthrough, the user confirms the test client is left **Opted out**. Consent history remains available; the walkthrough does not permanently erase records.

This manual run does **not** establish real Twilio/Sinch delivery, public callbacks, STOP/START receipt from a real phone, queue dispatch, or scheduled sends. It also does not manually verify the 30-minute recovery expiry, replacement-link invalidation, recovery-triggered revocation of an already active session, the IP-wide login limit, CSV consent preservation, or direct API authorization boundaries. Consult the automated coverage and remaining work in [PROGRESS.md](PROGRESS.md); live-provider acceptance remains deferred. No automated suite is rerun merely to record these manual results.
