# Fix SaaS Session Required On Monitor Add

## Goal

Fix the SaaS monitor-account add flow failing with `SaaS session required` by providing a minimal private-beta session bootstrap path.

## Root Cause

The SaaS monitor APIs (and all SaaS APIs) require a `saas-session` cookie validated by `requireCurrentSaasUser()`. This cookie is set when an `app_sessions` row exists for a `users` record in the MySQL database. However, **no API endpoint or UI flow exists to create a SaaS user/session**. The `createManualBetaUser()` and `createAppSession()` functions are defined in `server/saas/auth/session.ts` but never called from any route handler.

The existing `AuthPopoverPanel.vue` uses `useUserSession()` from `nuxt-auth-utils`, which:
1. Is not installed as a dependency in this project
2. Uses GitHub/Google OAuth — explicitly excluded by constraints
3. Has nothing to do with the `saas-session` cookie used by SaaS APIs

## Solution

### New server routes

- **`server/api/saas/auth/login.post.ts`** — POST `/api/saas/auth/login`
  - Accepts `{ email: string }`
  - Validates email format
  - Calls `createManualBetaUser()` → creates `users` row
  - Calls `createAppSession()` → creates `app_sessions` row
  - Calls `setAppSessionCookie()` → sets `saas-session` httpOnly cookie
  - Returns `{ ok: true, userId: string }`

- **`server/api/saas/auth/logout.post.ts`** — POST `/api/saas/auth/logout`
  - Requires authenticated session (`requireCurrentSaasUser`)
  - Revokes session from DB, clears cookie
  - Returns `{ ok: true }`

### Updated frontend

- **`pages/dashboard/monitor.vue`**
  - Added `loginEmail`, `loggingIn`, `loginError` reactive state
  - Added `handleLogin()` — submits email to `/api/saas/auth/login`, then refreshes monitor list
  - Added `handleLogout()` — calls `/api/saas/auth/logout`, resets state
  - Replaced plain unauthenticated banner with a login form (email input + submit button)
  - Error messages displayed below the form

## Requirements

- Add a minimal `/api/saas/auth/login` POST endpoint that accepts an `email` string, creates a user + session (using existing helpers), and sets the `saas-session` cookie.
- Add a corresponding `/api/saas/auth/logout` POST endpoint that clears the session.
- Add a minimal login UI to the monitor page so users can bootstrap a session before adding monitors.
- Preserve `requireCurrentSaasUser` on all SaaS APIs — do not weaken or bypass it.
- Keep hosted SaaS state separate from local IndexedDB workflows.
- Do not introduce GitHub/Google OAuth or Stripe.

## Acceptance Criteria

- [x] Root cause documented.
- [x] User can create a SaaS session by submitting an email via `/api/saas/auth/login`.
- [x] After login, the `saas-session` cookie is set and SaaS monitor APIs return data instead of 401.
- [x] After logout, the cookie is cleared and SaaS monitor APIs return 401 again.
- [x] Unauthenticated requests to SaaS APIs still return 401.
- [x] Raw WeChat cookies/session payloads are not exposed to the browser.
- [x] `PUPPETEER_SKIP_DOWNLOAD=1 yarn build` passes.

## Notes

- The session helper functions (`createManualBetaUser`, `createAppSession`, `setAppSessionCookie`) already existed in `server/saas/auth/session.ts`.
- The DB schema (`users`, `app_sessions`) already existed with proper indexes.
- This is a private-beta / local-only flow — no external identity provider needed.
- Biome formatting verified on all new files.
- All 37 SaaS files checked: 0 type errors, 0 biome errors.
