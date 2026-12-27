# Habinest authentication migration

Planning stage. Each sprint ends with a result we can demonstrate. Use disposable accounts in the emulator and staging throughout.

## Product decisions

- **Sign in** and **Create account** each offer email/password and Google. “Login” and “sign in” are the same action. Returning users land on their original permitted in-app destination, otherwise owners go to My listings and other roles go home.
- Email sign-up sends a verification link with resend support. Require verified email for protected Habinest actions. Google users with verified email proceed directly. New users complete the existing name and phone requirements and choose renter or owner once. An interrupted onboarding session resumes on return.
- Forgot password gives the same confirmation for any address. The email opens a Firebase action handler. A valid link allows a new password and returns to sign-in. Used or expired links offer another email. A Google user can continue with Google. A signed-in user can link an additional method after proving control. A provider collision prompts sign-in with the existing method before linking.
- Sign-out ends the Firebase client session on this browser and clears cached private profile and page data. Other devices stay signed in. A previously issued ID token can remain valid until expiry. Account disablement or an all-device revocation uses Admin revocation and server-side revocation checks.

## Architecture and permissions

React observes Firebase auth in one provider. A shared API client obtains a current Firebase ID token for protected Habinest API calls and sends it to Express in the Authorization bearer header. Firebase issues and refreshes this JWT. Express verifies it with the Admin SDK for the configured project, resolves the verified UID to a Mongo user, and supplies the existing req.user shape. MongoDB remains authoritative for roles and housing data. This avoids a second JWT issuer, duplicate role claims, and a separate localStorage login flag. [Firebase ID token verification](https://firebase.google.com/docs/auth/admin/verify-id-tokens)

| Actor | Preserved access | Enforcement |
|---|---|---|
| Visitor | Browse listings, maps and public reviews | Public routes |
| Signed-in user (renter) | Profile, bookmarks, reviews, visit booking | Existing authenticated routes and current account scope |
| Owner | Signed-in features plus create/manage own listings and view visits for own listings | Express role and listing ownership checks |
| Admin | Preserve existing signed-in access and stored role | Provision through a trusted operator. No public admin selection, automatic owner override, or new admin dashboard |

## Sprint 0 — Baseline and acceptance walkthrough

- [ ] Run local demo with disposable renter and owner accounts. Record current register → login → welcome → destination → profile → logout, refresh, second tab, and expired session. Capture status and visible outcome without recording tokens or passwords.
- [ ] Exercise bookmark, booking, review, create/update/delete listing, owner visit list, profile edits and assistant actions. Inventory every protected caller, including fetch, Axios, and the Vite visit-booking proxy which currently forwards cookies.
- [ ] Record password recovery and Google as missing in the baseline. Rehearse the proposed paths against the Auth Emulator with disposable identities before replacing the app screens. Rehearse real Google consent and email delivery later in staging.
- **Exit:** baseline journeys and expected outcomes recorded, including the current profile spinner on failure.

## Sprint 1 — Firebase project and environment

- [x] Local React and Express settings point to `habinest-firebase`. The Firebase Console shows Email/Password and Google enabled.

1. Create or select a staging Firebase project and register a Web app. Record its project ID, web API key, auth domain and app ID from Project settings. Use a separate project for production. [Web setup](https://firebase.google.com/docs/web/setup)
2. Under Authentication → Sign-in method enable Email/Password and Google. Set the support email and provider display name. Configure authorized domains for the actual local and staging hosts, then the production domain in its own project. Configure verification and password-reset email templates and allowed return destinations. [Email/password](https://firebase.google.com/docs/auth/web/password-auth) · [Google sign-in](https://firebase.google.com/docs/auth/web/google-signin)
3. Add these placeholders to the env example during implementation. Supply actual web settings to Vite during the frontend build and the matching project ID to Express at runtime. The web configuration is public. Cloud Run's existing runtime secret mount cannot configure an already-built Vite bundle.

   ```dotenv
   VITE_FIREBASE_API_KEY=<Web app apiKey>
   VITE_FIREBASE_AUTH_DOMAIN=<Web app authDomain>
   VITE_FIREBASE_PROJECT_ID=<project ID>
   VITE_FIREBASE_APP_ID=<Web app appId>
   FIREBASE_PROJECT_ID=<same project ID>
   ```

4. Update local.mjs to validate only VITE_BACKEND_* values as relative API paths, pass Firebase web settings separately, and distinguish demo, emulator and live requirements. Supply explicit public build args in the root Dockerfile or load an equivalent public runtime configuration before React starts.
5. For emulator runs use a demo project ID, connect the browser SDK to the local Auth Emulator, and set FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 for Express only in emulator mode. For live local development use Application Default Credentials for an authorized development identity. On Cloud Run attach a dedicated runtime service account and grant only permissions required by the selected Auth operations. Use a separate operator identity for imports. Keep private keys outside the browser, repository and chat. [Admin SDK setup](https://firebase.google.com/docs/admin/setup) · [Auth Emulator](https://firebase.google.com/docs/emulator-suite/connect_auth)
6. Install firebase in frontend and firebase-admin in backend using npm in each directory. Commit both lockfiles with the implementation.
- **Exit:** staging and emulator identities are isolated, Express verifies a token from the matching project, and a fresh production-mode build uses the intended public configuration.

## Sprint 2 — Identity migration and API

- [ ] Inventory bcrypt hash variants, email collisions, missing fields, roles and collection indexes on a staging copy. Rehearse Firebase's BCRYPT import with a known-password fixture and deterministic UID derived from the original Mongo ID. Preserve Mongo IDs and all domain relationships. Review conflicts individually and avoid linking an existing record solely by supplied email. Keep existing email verification status truthful. [Import users](https://firebase.google.com/docs/auth/admin/import-users)
- [ ] Add a unique partial firebaseUid index explicitly in deployment (cloud.mjs disables automatic index creation). Relax legacy password requirements and migrate the unique password index so multiple provider-only accounts can exist. Persist UID and role once, handle retries and unique-field conflicts, and preserve trusted existing roles. Import in audited, resumable batches.
- [ ] Introduce verified-identity middleware, an idempotent profile onboarding endpoint, and role/ownership checks. Derive identity from the verified token. Allow only user/owner at initial public onboarding. Protect role updates and reject owner actions on another owner's listing. Keep current user API response shape and exclude legacy tokens/passwords from every user response.
- [ ] Exercise unauthenticated (401), incomplete onboarding, unverified email, forbidden (403), revoked and disabled accounts. An unavailable dependency gets a retryable error. Existing public browsing continues.
- **Exit:** imported users sign in with their original password, new Google users can onboard, and protected routes return only authorized data.

## Sprint 3 — React sign-in, recovery and sign-out

- [ ] Replace LoginPage, RegisterPage and the welcome redirect with the two-provider flow. Handle wrong password, cancelled popup, existing provider, verify/resend and interrupted onboarding. Use explicit provider linking only after account control is established. [Account linking](https://firebase.google.com/docs/auth/web/account-linking)
- [ ] Implement reset email, completion and expired-link retry. Move password changes and verified email changes to Firebase with recent reauthentication. Sync verified email into Mongo; retain existing name/phone editing. [Manage users](https://firebase.google.com/docs/auth/web/manage-users)
- [ ] Use one auth observer, one profile fetch per identity change and one logout action. Remove localStorage.isLoggedIn reads/writes across pages. Profile distinguishes loading, signed out, error/retry and ready. Ignore stale private responses arriving after logout or user switch.
- [ ] Update route guards, navbar and every protected caller. Forward bearer auth through the local visit proxy. Keep bearer tokens scoped to Habinest endpoints. Handle token expiry through the SDK and bound any retry. Confirm browser back, reload and sign-out across tabs.
- **Exit:** both providers reach the correct destination; every error has a visible next action; a signed-out profile never spins indefinitely.

## Sprint 4 — End-to-end rehearsal and Cloud Run cutover

| Re-run | Pass condition |
|---|---|
| Create account → verify → complete profile | Exactly one Firebase identity and one Mongo profile, including retry after interruption |
| Password and Google sign-in, popup cancellation and linking | Correct role and destination, actionable cancellation, no duplicate profile |
| Forgot password, valid/expired/used links | Generic request acknowledgement, successful reset, old password fails, new password works |
| Logout, two tabs, reload, session expiry, API outage | Correct navbar and guards, private data clears, actionable error or sign-in prompt |
| Renter, owner, second owner, admin and guest | Baseline features work; role and ownership restrictions hold at API level |
| Existing accounts and Cloud Run | Existing bookmarks, visits, listings and roles remain attached; real email links and Google callback work on staging HTTPS |

- [ ] Run automated emulator integration and browser tests; repeat the matrix against the staging revision with real test inboxes and Google test accounts. Record environment, account role, expected/actual and pass/fail for each case.
- [ ] Back up identity mappings, reconcile counts and conflicts, and schedule a bounded write freeze or delta import so new registrations and credential changes cannot fall between snapshots. Require a successful staging rehearsal before routing production traffic.
- [ ] Switch the matching web build and API together. Prompt existing browser sessions to sign in once. Monitor sign-in, onboarding and 401/403/error rates without logging credentials. Retain the previous revision and a tested rollback procedure that handles Firebase-only users and password changes made after cutover; do not silently restore stale credentials.
- [ ] After the rollback window and reconciliation, retire legacy auth endpoints, token cookies, hash storage and signing secrets. Re-run the acceptance matrix and update setup/deployment instructions.
- **Exit:** recorded staging and production smoke results, preserved housing data, and no application dependency on the legacy session.
