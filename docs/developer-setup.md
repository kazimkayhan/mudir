# Developer setup

## First-run flow

1. `/welcome`: pick a theme
2. `/setup`: the one account (name, email, password), then a one-time recovery code to write down
3. `/login`: sign in (setup does not sign you in automatically)

There is no licence or activation step.

## Forgotten owner password

The app is offline, so there is no email reset. Setup shows the owner a recovery code such as `K7MD-Q4XP-9RTA-WB3H` (16 characters, no I, L, O, 0 or 1) once; only its bcrypt hash is stored in `users.recovery_code_hash`.

From `/login`, «رمز را فراموش کرده‌اید؟» opens `/reset-password`. The owner types the code (case, spaces, dashes and Persian digits are ignored) and a new password. Each active owner with a code is checked. On success the password changes, the used code is replaced, and the page shows the new code to write down. The reset is written to the audit log as `auth.owner_password_reset`.

In Settings, «کد بازیابی رمز» lets a signed-in owner make a new code after typing their current password (audit: `auth.recovery_code_renewed`). Owners from installs older than schema version 28 have no code until they make one there.

If no owner has a code and the password is lost, there is no way back in from the app.

## Backups

Daily backups are written to the `backups` folder inside the data folder (`D:\MudirData\backups` on most PCs) as `.mudir-backup` zip files that hold the database. Older backups may also contain `license.json` or a `company` folder (logo, stamp, signature); restore ignores both.

## Google Drive backup (optional)

Users can connect Google Drive in the **Google Drive** section of **Settings** to upload backups to a folder named `Mudir Backups`.

### Google Cloud setup

1. Create a project in [Google Cloud Console](https://console.cloud.google.com/).
2. Enable **Google Drive API**.
3. Configure **OAuth consent screen** (External or Internal for Workspace).
4. Create an **OAuth client ID** with application type **Desktop app**.
5. Add authorized redirect URI: `http://127.0.0.1:8765/callback`
6. Copy the client ID (ends with `.apps.googleusercontent.com`) and paste it in Mudir settings when connecting.

The app uses the `drive.file` scope, so it can only see files Mudir created. It stores the tokens in `google-drive-auth.json` in the data folder (`D:\MudirData` on most PCs), so treat that file like a password.

During sign-in, Mudir opens the browser and waits for the callback on localhost port 8765, so that port must be free.
