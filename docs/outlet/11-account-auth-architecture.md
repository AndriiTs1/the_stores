# THE STORES — Account and Authentication Architecture

Date: 2026-12-15
Status: Architecture baseline

## Core principles

- One Better Auth identity and session system.
- Preserve existing PostgreSQL and Prisma architecture.
- Preserve existing Account Dashboard design.
- No additional customer authentication pages.
- No parallel authentication systems.
- Reuse shared Account and Checkout components.
- Global customer profile independent of storefront.
- Preserve existing employee access and role boundaries.

## Customer authentication

- One SIGN IN OR REGISTER entry point.
- Existing customers authenticate using email and password.
- Failed sign-in must never automatically create an account.
- New registration requires proof of email ownership.
- Existing passwords must never be replaced by registration.
- Prevent account enumeration and pre-account takeover.
- Email verification must not bypass existing credentials.
- Support secure password recovery and sign-out.
- Never grant staff privileges through customer registration.

## Security requirements

- Server-side authorization for every protected operation.
- Distributed rate limiting suitable for Vercel.
- Trusted origins must be explicitly validated.
- Protect against CSRF, replay and concurrent registration.
- Hash verification codes and enforce expiry.
- Enforce attempt limits and single-use verification.
- Preserve compatibility with existing employee credentials.
- Define session expiry and revocation policies.
- Never expose passwords, OTPs or secrets in logs.
- Final security parameters require implementation validation.

## Customer profile

- Use authenticated userId as the ownership boundary.
- Existing saved profile takes precedence after sign-in.
- Never silently overwrite an existing profile with guest input.
- Profile email is derived from authenticated identity.
- Email changes require a separate secure identity operation.
- Explicit SAVE CHANGES action.
- Validate and persist data on the server.
- Protect against duplicate and concurrent submissions.
- Preserve international address support.

## Checkout integration

- Reuse shared customer details components.
- Prefill authenticated customer details from the server.
- Preserve guest checkout.
- Do not restore persistent checkout drafts.
- Preserve delivery-country restrictions.
- Preserve existing payment and order security.
- Preserve immutable order address snapshots.
- Never grant order access based only on matching email.

## User experience

- Preserve approved desktop design.
- Complete tablet and mobile authentication.
- Support German, French, Italian and English.
- Accessible validation, focus and keyboard navigation.
- Compatible with browser autofill and password managers.
- Clear loading, success and error states.

## Delivery plan

### Stage 0 — Architecture
0.1 Project baseline
0.2 Better Auth and API
0.3 Database and environments
0.4 Account and Checkout
0.5 Technical standards
0.6 Architecture baseline

### Stage 1 — Security
1.1 Better Auth configuration
1.2 Trusted origins
1.3 Distributed rate limiting
1.4 Password and session policy
1.5 Customer and employee access boundaries
1.6 Secrets and token compatibility
1.7 Migration and security regression

### Stage 2 — Email
2.1 Provider selection
2.2 Sender domain and environments
2.3 Server email service
2.4 Localized email templates
2.5 Delivery and failure handling

### Stage 3 — Authentication
3.1 Unified authentication contract
3.2 Existing customer sign-in
3.3 Email ownership verification
3.4 Secure customer registration
3.5 Credential setup and duplicate protection
3.6 SIGN IN OR REGISTER
3.7 Password recovery
3.8 Sign-out and session lifecycle — sign-out locally accepted, not deployed (see Stage 3.8 below)

### Stage 4 — Profile and Checkout
4.1 Existing profile hydration
4.2 New customer profile persistence
4.3 Field validation
4.4 Save changes and overwrite protection
4.5 Checkout prefill
4.6 Guest checkout and order isolation

### Stage 5 — User experience
5.1 Desktop
5.2 Tablet
5.3 Mobile
5.4 Localization
5.5 Accessibility and autofill

### Stage 6 — Quality assurance
6.1 Unit and component tests
6.2 Auth and database integration tests
6.3 Security and concurrency tests
6.4 Cross-browser E2E tests
6.5 Performance and scalability
6.6 Full regression and production build

### Stage 7 — Deployment
7.1 Documentation and Git
7.2 Vercel Preview environment
7.3 Preview deployment
7.4 Preview acceptance
7.5 Approved production release and rollback plan

## Acceptance rules

- One implementation substep at a time.
- Verify existing architecture before modifying code.
- Preserve unrelated working-tree changes.
- Run relevant tests, TypeScript, ESLint and Git diff checks.
- Do not mark unverified functionality as complete.
- No temporary security bypasses.
- No database migrations without explicit approval.
- No production changes without explicit approval.

## Open implementation decisions

- Exact registration and verification protocol.
- Email provider and delivery infrastructure.
- Final hosted rate-limit thresholds, proxy trust and activation policy.
- Password policy and compromised-password checks.
- Session lifetime and revocation parameters.
- Trusted custom-domain lifecycle.
- Legacy authentication removal.
- Profile and optional-address validation contract.

Resolve these decisions within their assigned substeps
before implementing the corresponding functionality.


## Stage 1.3 — Distributed rate limiting

Date: 2026-12-15.
Branch: feature/outlet-foundation.
Base commit: 1c44335.
Evidence: local working tree.

Status: Local DEV acceptance passed.
Independent security audit: PENDING.
Hosted acceptance: PENDING.
Production activation: NOT AUTHORIZED.

### Implementation

- One Better Auth identity and session system.
- PostgreSQL-backed distributed rate limiting.
- General rate limit: 100 requests per 10 seconds.
- Sign-in IP rule: 3 requests per 10 seconds.
- Account limit: 10 attempts per 15 minutes.
- Atomic account counter with fixed expiration.
- Denied attempts do not extend expiration.
- Normalized email keys derived using HKDF and HMAC-SHA256.
- UUID generation protects against stale counter resets.
- Conditional reset matches key, count, expiration and generation.
- Reset requires verified successful authentication.
- Independent endpoint state for nested authentication calls.
- Conservative reset policy for accounts with enabled 2FA.
- Cleanup batches limited to 500 expired records.
- Cleanup uses FOR UPDATE SKIP LOCKED.
- Active counters are preserved.

### Environment boundaries

- Account throttle plugin enabled only in guarded local DEV.
- Existing Better Auth database rate limiting remains enabled.
- Customer self-registration remains disabled.
- Hosted proxy trust requires separate verification.
- Automatic cleanup scheduling is not implemented.
- Production activation requires secure recovery and abuse resistance.
- No migration or deployment authorized by this record.

### Acceptance evidence

| Check | Result |
|---|---|
| Unit and integration | 224/224 PASS |
| PostgreSQL account throttle | 9/9 PASS |
| PostgreSQL isolated cleanup | 1/1 PASS |
| HTTP acceptance suite | 6/6 PASS |
| Total | 240/240 PASS |
| TypeScript | PASS |
| Relevant ESLint | PASS |
| Git diff checks | PASS |

Results were collected across multiple successful runs.
This is not a full-project regression claim.

### HTTP acceptance

- 31.1 Safe synthetic user fixture: PASS.
- 31.2 Successful authentication and reset: PASS.
- 31.3 Account attempt limit: PASS.
- 31.4 Combined IP and account protection: PASS.
- 31.5 Account and session isolation: PASS.
- 31.6 Final regression and isolated cleanup: PASS.

Synthetic users, credential accounts, sessions and
account counters were removed by acceptance tests.
Shared IP rate-limit records were not broadly deleted.

### Test reproduction

Unit regression:

    npx --no-install vitest run src/lib/auth-throttle src/lib/auth-origins prisma/database-environment-guard --exclude '**/*.database.test.ts'

Guarded DEV database tests:

    RUN_AUTH_THROTTLE_DEV_TESTS=1 npx --no-install vitest run src/lib/auth-throttle.database.test.ts

    RUN_AUTH_CLEANUP_DEV_TESTS=1 npx --no-install vitest run src/lib/auth-throttle-cleanup.database.test.ts

HTTP tests require the guarded local DEV server.
Run each file separately with NODE_ENV=development
and RUN_AUTH_THROTTLE_HTTP_DEV_TESTS=1.
Wait at least 11 seconds between HTTP test files.

- auth-http-test-fixture.database.test.ts
- auth-throttle-http.database.test.ts
- auth-throttle-http-reset.database.test.ts
- auth-throttle-http-limit.database.test.ts
- auth-throttle-http-ip.database.test.ts
- auth-throttle-http-isolation.database.test.ts

All test files are located in src/lib.
Verify actual passed, failed and skipped counts.

### Outstanding requirements

- Independent Claude Code security audit.
- Review and resolve confirmed audit findings.
- Hosted proxy trust and IP extraction.
- Deliberate account-lockout abuse resistance.
- Secure registration and password recovery.
- Final password and session policies.
- Customer and employee access boundaries.
- Secret rotation and throttle-key continuity.
- Database failure behavior and observability.
- Bounded automatic cleanup scheduling.
- Hosted concurrency and scalability acceptance.
- Browser and full application regression.
- Explicit Preview and Production authorization.

Known tooling warning: future Vitest native
configuration-loader compatibility.
Recorded tests passed despite this warning.

### Acceptance boundary

Local DEV acceptance only.
Commercial and Production readiness are not established.
The separate 219-task Outlet roadmap remains unchanged.

## Approved customer Account UI contract

Date: 2026-12-15.

Status: Architecture and desktop design approved.
Implementation and acceptance pending.

### Customer entry

- Preserve the existing storefront Account route.
- Anonymous customers see a dedicated sign-in screen.
- Do not display the Account sidebar before authentication.
- Do not require personal or delivery details to sign in.
- Authenticated and authorized customers see Account Center.
- Preserve the accepted Personal details form and sidebar.
- Handle unverified email separately from anonymous access.
- Handle profile loading errors separately from authentication.

### Desktop design

- Center the sign-in form within the storefront workspace.
- Maximum form width: 400 CSS pixels.
- Input and button height: 48 CSS pixels.
- Use the existing storefront accent for the primary action.
- Use an outlined registration action when registration is ready.
- Preserve the existing storefront header and footer.
- Support DE, FR, IT and EN.

### Authentication boundaries

- Preserve one Better Auth identity and session system.
- Reuse existing authentication logic.
- Preserve the internal employee login interface.
- Preserve server-side customer authorization.
- Preserve validated return destinations.
- Do not treat profile loading failure as anonymous access.
- Registration and recovery require their own acceptance gates.
- Do not expose nonfunctional registration or recovery actions.

### Profile and Checkout

- Preserve shared CustomerDetailsFields.
- Preserve independent first and last name fields.
- Preserve salutation and international phone controls.
- Preserve accepted balanced Account address geometry.
- Preserve existing Checkout behavior and guest checkout.
- Do not introduce duplicate customer identities.

### Acceptance evidence

- Existing Account geometry: 48/48 browser tests passed.
- Shared form regression: 143/143 tests passed.
- TypeScript and relevant ESLint passed.
- New anonymous entry screen acceptance remains pending.
- Existing geometry tests must later target authenticated profiles.
- Internal login regression is required.
- Tablet, mobile and full accessibility acceptance remain pending.

### Release boundaries

- No production activation authorized.
- No database migrations authorized.
- Independent authentication security audit remains pending.
- Existing authentication roadmap remains unchanged.

## UI.04 — Approved Desktop Account Entry

Approved: 2026-12-15.

### Design contract

- Anonymous customers see a dedicated account entry screen.
- No account sidebar or personal address fields before authorization.
- Preserve the existing storefront header and footer behavior.
- Center the entry within the available main workspace.
- Maximum form width: 400 CSS pixels.
- Email, password and primary action height: 48 CSS pixels.
- Reuse existing storefront design tokens.
- Reuse the existing LoginForm and Better Auth implementation.
- Preserve the default internal login variant.
- Customer sign-in uses the storefront accent color.
- Customer email placeholder is customer-oriented.
- No arrow icon in the customer sign-in button.
- Preserve the existing validated login return policy.

### Approved final screen

1. Welcome to THE STORES.
2. Sign in to your account.
3. Email address.
4. Password with visibility control.
5. Forgot password.
6. Primary SIGN IN button.
7. New to THE STORES separator.
8. Secondary outlined CREATE ACCOUNT button.
9. Secure access notice.
10. Privacy Policy and Terms & Conditions links.

Support DE, FR, IT and EN.

Registration must not require phone or delivery address.
Preserve guest checkout and the existing shared customer details form.

### Implemented components

- src/components/account-entry-workspace.tsx
- src/components/account-entry-screen.tsx
- src/components/auth/login-form.tsx
- src/app/s/[site]/[locale]/account/page.tsx

### Recorded desktop acceptance

- Chromium: 16/16 combinations passed.
- WebKit: 16/16 combinations passed.
- Firefox: 16/16 combinations passed.
- Total: 48/48 combinations passed.
- Total: 1008/1008 browser assertions passed.
- Locales: DE, FR, IT, EN.
- Viewports: 1920x1080, 1440x900, 1280x800, 1024x768.
- Form width and control heights verified.
- Horizontal and vertical centering verified.
- No horizontal overflow.
- No anonymous account sidebar or address fields.
- Existing desktop footer hiding behavior preserved.
- Login return regression: 30/30 passed.
- Git diff checks passed.

### Remaining acceptance requirements

- Persist desktop entry checks in the E2E suite.
- Adapt existing profile geometry tests to authorized fixtures.
- Complete customer login localization.
- Verify all server access states independently.
- Verify password visibility and submission behavior.
- Handle rate limiting and network errors correctly.
- Complete registration and email verification.
- Complete password recovery.
- Connect verified legal information routes.
- Complete internal login regression.
- Complete tablet, mobile and accessibility acceptance.
- Recheck final geometry after all controls are implemented.
- Review the independent security audit.

Do not display nonfunctional registration or recovery controls.

Desktop design approved.
Current desktop entry geometry accepted.
Complete customer account functionality remains pending.

Production deployment is not authorized.
No database migration is required by this UI package.

## Approved customer registration journey

Date: 2026-12-15

Status: User journey approved.
Technical implementation and security acceptance pending.

### Customer journey

1. Enter email address.
2. Prove ownership of the email address.
3. Enter first name, last name and password.
4. Complete secure server-side account activation.
5. Enter the Account Center after authorization.

Phone and delivery address are not required.
Preserve guest checkout.
Support DE, FR, IT and EN.

### Identity and authorization boundaries

- Preserve one global Better Auth identity system.
- Preserve existing employee credentials and login.
- Never grant staff memberships through registration.
- Never overwrite existing credentials through registration.
- Prevent public registration from becoming an alternative
  authentication path into privileged employee accounts.
- Email ownership proof alone must not grant full account access.
- Issue a full customer session only after secure activation.

### Verification requirements

- Store verification secrets securely.
- Enforce expiry, attempt limits and resend limits.
- Require atomic single-use consumption.
- Protect against replay and concurrent requests.
- Prevent account enumeration and pre-account takeover.
- Validate all return destinations.
- Never log passwords, verification codes or tokens.
- Test email scanner behavior if verification links are used.

### Registration integrity findings

- Standard email/password registration creates credentials
  before email ownership is established.
- Standard JWT email verification does not establish
  strict atomic single-use consumption.
- Email OTP and Magic Link are available in Better Auth 1.7.27.
- Neither plugin is approved for unrestricted activation.
- Magic Link may create a full session before registration
  completion and may authenticate existing users.
- Account credential uniqueness requires additional review.
- Existing Prisma schema and migration inventory do not
  show a composite credential uniqueness constraint.
- Prisma Adapter transaction support exists but is not
  explicitly enabled in the current configuration.
- Concurrent credential creation requires database tests.
- Existing membership authorization must be preserved.

### Implementation ownership

- Stage 3.3: Email ownership verification.
- Stage 3.4: Secure customer registration.
- Stage 3.5: Credential setup and duplicate protection.
- Stage 3.6: Customer authentication interface.
- Stage 3.7: Password recovery.
- Stage 3.8: Session lifecycle.

### Outstanding technical decisions

- Exact verification mechanism: OTP or secure link.
- Restricted registration proof lifecycle.
- Atomic activation and credential uniqueness strategy.
- Email provider and delivery infrastructure.
- Verification and resend security parameters.
- Database migration requirements, if any.

### Release boundaries

- Customer self-registration remains disabled.
- No new authentication plugins activated.
- No nonfunctional registration or recovery controls.
- No database migration authorized.
- No production deployment authorized.
- Independent security audit remains pending.
- PostgreSQL concurrency acceptance remains pending.
- Existing authentication roadmap remains unchanged.

---

## UI.05 — Sign-in and Registration UX refinement

Date: 2026-12-15

Status: Design refinement required.
Implementation: Pending user acceptance.

### 1. Objective

Bring both customer authentication modes to a consistent,
premium-quality storefront experience.

The two modes must look and behave as parts of one interface,
not as separate pages with independently changing dimensions.

### 2. Existing approved architecture

- Preserve the existing Account route.
- Preserve the storefront header and footer.
- Preserve the existing LoginForm and Better Auth.
- Preserve the internal employee login.
- Preserve validated returnTo behavior.
- Preserve the single global customer identity.
- Preserve existing Checkout architecture.
- Reuse existing storefront design tokens.
- Support DE, FR, IT and EN.

### 3. Shared visual contract

- One stable workspace for both modes.
- One consistent content width.
- One fixed position for the page heading and tabs.
- One consistent card geometry.
- Switching modes must not move the heading or tabs.
- Card dimensions must not jump unexpectedly.
- No duplicate headings.
- Consistent typography, spacing, borders and controls.
- Preserve keyboard focus and visible focus indicators.
- Do not introduce unnecessary decorative elements.

### 4. Sign-in requirements

Preserve the approved desktop composition:

1. Welcome heading.
2. Supporting description.
3. Sign-in / Create account switcher.
4. Email.
5. Password with visibility control.
6. Forgot password.
7. Primary sign-in action.
8. Registration separator and secondary action.
9. Security notice.
10. Legal links.

Do not change authentication behavior merely to improve appearance.

### 5. Registration requirements

- First name.
- Last name.
- Email address.
- Password.
- Password visibility control.
- Password requirements.
- Required legal consent.
- Field-level validation.
- Accessible error messages.
- Honest registration status.

Proposed decisions requiring separate approval:

- Remove password confirmation.
- Require a 15-character password.
- Show registration only in guarded DEV.
- Exact email verification journey.

No registration network requests or account creation
until the secure registration implementation is approved.

### 6. Responsive design contract

Desktop:
- Maximum form width: 400 CSS pixels.
- Both modes use the same workspace geometry.
- At 1280x800 and above, keep the complete forms
  visible without unnecessary vertical scrolling.

Tablet:
- Adapt the workspace to available width.
- Preserve balanced spacing and readable typography.
- No horizontal overflow.
- Controls remain touch-friendly.

Mobile:
- Full available content width with safe side margins.
- Stack fields where necessary.
- Keep input text at least 16 CSS pixels.
- Minimum interactive target: 44 CSS pixels.
- Inputs and buttons target 48 CSS pixels in height.
- Support browser autofill and password managers.
- Prevent the keyboard from obscuring focused fields.
- Respect safe areas and reduced-motion preferences.

Responsive acceptance must cover both authentication modes,
all four locales and all supported browsers.

### 7. Shared Account and Checkout boundaries

- Preserve shared CustomerDetailsFields.
- Preserve separate first and last name fields.
- Preserve salutation and international phone controls.
- Preserve the accepted Checkout layout.
- Do not introduce a second customer profile form.
- Do not modify Checkout as part of this UI refinement.

### 8. Implementation sequence

S0 — Measure existing interface without modifying files.
S1 — Record approved design decisions.
S2 — Stabilize shared workspace and card geometry.
S3 — Eliminate layout movement when switching modes.
S4 — Refine sign-in.
S5 — Refine registration.
S6 — Responsive adaptation and accessibility.
S7 — Automated regression and final acceptance.

Each stage requires independent verification.

### 9. Acceptance requirements

- No unexpected layout movement when switching modes.
- Consistent geometry across both modes.
- No horizontal overflow.
- No clipped text or controls.
- DE, FR, IT and EN verified.
- Chromium, WebKit and Firefox verified.
- Desktop, tablet and mobile verified.
- Keyboard navigation and screen-reader semantics checked.
- Existing authentication behavior preserved.
- Existing employee login regression passes.
- Existing Checkout regression passes.
- TypeScript, ESLint and relevant tests pass.

Actual test results must be recorded.
Do not report unexecuted tests as passed.

### 10. Project-wide responsive adaptation

After both authentication modes have been implemented,
tested and explicitly accepted by the user:

Start a separate project-wide responsive audit.

Do not automatically modify the entire project during
the authentication UI refinement.

The project-wide audit must first inspect existing pages,
components, shared layouts and responsive design tokens.

Then prepare a prioritized issue report and implementation
plan before making changes.

Preserve approved desktop designs and existing business logic.
Work one step at a time with independent acceptance.

### 11. Change restrictions

- No Production changes.
- No database migrations.
- No authentication architecture replacement.
- No temporary security bypasses.
- No unrelated refactoring.
- No deletion of existing functionality.
- No changes to approved Checkout behavior.

Desktop authentication design and security boundaries
remain governed by the preceding approved sections.

---

## AUTH-01 — Customer-auth development environment

Date: 2026-12-17.
Branch: feature/customer-auth (from main 310631d), worktree
/Users/andrei/Desktop/the_stores_mobile_release.
feature/outlet-foundation and its working folder are unchanged.

Status: AUTH-01a/01b/01c PASS (owner). AUTH-01d: base schema
applied to customer-auth-test, awaiting owner acceptance.

### Database

- Separate Neon project the-stores-customer-auth-test
  (damp-recipe-35263612), Free plan, Frankfurt, PostgreSQL 18.
- Endpoint ep-plain-firefly-bh2d5gln, database neondb, role
  neondb_owner, direct connection (no pooler).
- Created empty by the owner; no data or schema copied from
  any other database.
- Read-only inspection (AUTH-01c): PostgreSQL 18.7, only the
  public schema, no user tables, views, sequences, types or
  functions, no _prisma_migrations, extension plpgsql only.
- Synthetic test data only (example.invalid), removed by the
  tests that create it.

### Connection

- Single source: .env.customer-auth.local in the worktree
  (owner-created, mode 600, git-ignored) with exactly
  THE_STORES_DATABASE_TARGET=customer-auth-test and DATABASE_URL.
- Every command runs through the wrapper:

      npm run with-customer-auth-env -- <command> [args]

- The wrapper (scripts/with-customer-auth-env.mts,
  prisma/customer-auth-env.ts) refuses a missing file, a file
  readable by others, extra or missing variables, a wrong
  marker, any database connection variable already set in the
  shell (DATABASE_URL, DIRECT_URL, POSTGRES_*, PG*, NEON_*) and
  any host other than the approved endpoint. It prints refusal
  codes only, never the connection string.
- The command starts with DATABASE_URL already set, so .env and
  .env.local cannot replace it. Verified for dotenv, @next/env
  (development and test), prisma.config.ts and Vitest; without
  the wrapper all of them fall back to the OUTLET DEV database
  in .env.
- Playwright loads no environment itself; the DEV customer
  bridge uses @next/env and is covered by the same check.
- A customer-auth dev server must use its own port; port 3000
  serves the OUTLET DEV database.

### Database guard

- prisma/database-environment-guard.ts: environment
  customer-auth-test with its own host.
- Allowed only with the marker and the approved host, TLS
  verify-full, channel_binding=require, database neondb and no
  pooler.
- Refused: Production (PRODUCTION_DATABASE_FORBIDDEN), OUTLET
  DEV, TEST, Preview and unknown endpoints
  (DATABASE_ENVIRONMENT_MISMATCH), missing marker
  (DATABASE_TARGET_MARKER_REQUIRED). The marker also blocks
  development and test operations
  (DATABASE_TARGET_MARKER_MISMATCH).
- auth.ts, the HTTP test fixtures, the Playwright customer
  bridge and the guarded Prisma command choose the target with
  localDatabaseEnvironment(): development unless the marker is
  set. Behaviour without the marker is unchanged.
- Guarded Prisma command: only deploy is allowed for
  customer-auth-test (no migrate dev, no studio). Seed and
  demo updates remain development-only.

### Verification (AUTH-01c)

| Check | Result |
|---|---|
| Guard and wrapper unit tests | 75/75 PASS |
| Full unit suite | 1895 PASS, 32 SKIP, 0 FAIL |
| TypeScript, ESLint, prisma validate, git diff --check | PASS |
| Wrapper: precedence probes (5 loaders, Vitest) | PASS |
| Wrapper: conflicting shell variables, no command | refused |
| Read-only database inspection | PASS |

### Migration strategy

- AUTH migrations are created only against customer-auth-test
  (migrate dev --create-only after approval), with timestamps
  after 20261217084517, touching only identity tables.
- Applied migration.sql files are never changed; no migrate
  reset or migrate dev against shared databases.
- Before the AUTH release, verify on two empty branches of the
  test project that 15 → AUTH → OUTLET 16/17 and
  15 → OUTLET 16/17 → AUTH give the same catalog snapshot,
  complete history with matching checksums and no drift.
- Integration by merges only: feature/customer-auth → main,
  then main → feature/outlet-foundation.

### AUTH-01d — worktree fail-closed and base schema

Commit 3719a00 (AUTH-01c), local only, not pushed.

Worktree fail-closed (owner decision, variant A): in the AUTH
worktree only, DATABASE_URL in .env and .env.local is
postgresql://customer-auth-wrapper-required.invalid/neondb.
All other variables are unchanged; the main working folder's
environment files are unchanged (checksums verified).

Without the wrapper, verified:
- dotenv, @next/env (development and test), prisma.config.ts
  and Vitest resolve the unreachable placeholder.
- Raw Prisma CLI: P1001, host unreachable.
- Seed, demo update, guarded deploy and migrate, Playwright
  customer bridge: DATABASE_ENVIRONMENT_MISMATCH.
- next dev: pages fail (guard refusal, P1001); the OUTLET DEV
  host is never contacted.

Residual risk: a DATABASE_URL exported explicitly in the shell
takes precedence over .env and would bypass the placeholder.
No such variable is set in the shell or zsh profiles. The
wrapper refuses to run when one is set.

Credentials in the AUTH worktree: STRIPE_* are empty (local
test payment mode only, no Stripe calls). RESEND_API_KEY is a
real key with a resend.dev sender; no code sends email yet.
Email isolation is decided in Stage 2.

Base schema, applied once with
npm run with-customer-auth-env -- npm run db:deploy:

| Check | Result |
|---|---|
| Pre-checks (branch, clean tree, 15 migrations identical to origin/main, endpoint, marker, PostgreSQL 18.7, neondb, direct, empty, no _prisma_migrations) | PASS |
| Deploy to Production, OUTLET DEV, TEST, Preview hosts with the marker | refused before Prisma |
| Applied | 15/15, exit 0 |
| migrate status | up to date |
| Drift (database vs schema.prisma) | no difference |
| History | 15 rows, names match, checksums match, none unfinished, rolled back or with logs |
| Catalog | 27 tables, 27 primary keys, 31 foreign keys, 3 checks, 169 not-null, 66 indexes, 12 enums, 2 functions, 2 triggers |
| Data | all tables empty except _prisma_migrations (the seller INSERT copies from the empty Store table) |
| OUTLET objects | none (no AuditLog, no Store status/kind) |
| Advisory locks, other sessions | 0 |
| OUTLET folder, Production (dpl_Am1kEDHqJzuJoXTgHsH2QCu7aAKB), main ENV | unchanged |

Status: AUTH-01d PASS (owner, 2026-12-17).

### Standing obligations

- AUTH database work runs only through the protected wrapper
  (npm run with-customer-auth-env -- <command>). The worktree
  placeholder is fail-closed, but a DATABASE_URL exported in the
  shell would bypass it: never export database variables there.
- Resend must be isolated before any email-sending test: a
  non-delivering test transport by default, real delivery only
  with separate approval (Stage 2).
- AUTH and OUTLET migration compatibility must be verified on
  empty branches of the test project before the AUTH release
  (15 → AUTH → OUTLET 16/17 and 15 → OUTLET 16/17 → AUTH:
  identical catalog, complete history, no drift).

### Next step

Stage 3.8 (sign-out): done locally, see “Stage 3.8 — Customer
sign-out”.

## Stage 3.8 — Customer sign-out

Date: 2026-12-18. Branch feature/customer-auth, local commits
8b532ba … 983077e, not pushed, not deployed.

Status: locally accepted (owner, Stages 3.8a–3.8d.4a; final
acceptance 3.8e pending). Not released: no Preview, no
Production. Decisions: 08-decisions.md ADR-AUTH-001 … 005.

### Server

- POST /api/auth/sign-out (Better Auth 1.7.27) with a before
  hook (src/lib/auth-sign-out-hook.ts): revokes only the session
  of the signed cookie and reads it back. 200 only when the
  session is confirmed gone; 503 SIGN_OUT_UNCONFIRMED otherwise
  (cookie kept, a retry is safe). No cookie or a forged one:
  nothing revoked. Better Auth's rate limit and Origin check run
  first; a foreign Origin answers 403.
- After sign-out the old token is invalid; a repeated or
  parallel sign-out answers 200 and changes nothing else. Other
  sessions of the customer (other devices) and staff sessions
  are independent; a staff member signing out ends only that
  browser's session.
- The cart cookie is not touched by sign-out.
- Global Better Auth settings unchanged (session lifetime
  7 days, refresh after 1 day, no cookie cache).

### Personal data guard

- Every render of the Account page carries an opaque view
  binding (src/lib/account-view-binding.ts):
  salt "." HMAC(HMAC(auth secret, label), salt ":" session id),
  new salt per render. It proves nothing by itself; the session
  cookie stays the only authorization.
- GET /api/account/session answers { state, match } for the
  binding the page holds: a separate session read with
  disableRefresh, so a check never extends the session (Better
  Auth still deletes an expired session row on any read).
  503 when the session cannot be read; never cached.
- Profile writes require the page's binding
  (requireCustomerForView): a form rendered for another session
  cannot save (VIEW_SESSION_MISMATCH).
- Client guard (src/lib/account-session-guard.ts,
  src/components/account-session-guard.tsx), fail-closed:
  - every showing of personal content needs its own
    confirmation (hydration, client navigation, Router Cache
    restore, reconnected effects); server markup arrives hidden
    and inert until confirmed;
  - a visible page is checked every 30 s (± 10 %) and hidden
    45 s after the last confirmed check was sent, whatever is
    pending; request timeout 10 s; focus and online check at
    once; hidden tabs are not checked;
  - another session: the content is unmounted (stale form
    state destroyed) and the page reloaded once (reloadOnce: no
    automatic reload without sessionStorage, none from a
    document made by a guard reload, a click always reloads);
  - unconfirmed (network, 503, timeout, malformed answer):
    hidden with a retry; periodic checks stop; focus, online
    and tab return retry in the background no sooner than a
    backoff of 5 s doubling to 60 s, counted from each automatic
    attempt, never cancelling a check in flight; a click
    bypasses the backoff;
  - other tabs: BroadcastChannel and a storage event announce a
    sign-out (no token, email or id); without both, a visible
    stale page is hidden at the latest by the 45 s rule.

### Sign-out button

- Account menu (wide screens), bottom of the Account page and
  the Account panel (phones). One request at a time
  (signOutOnce). While pending: aria-disabled (not disabled),
  so the keyboard focus stays on the button; repeated
  activation does nothing; the look is the former disabled
  look. Errors are announced (role="alert") and tied to the
  button; the component never moves the focus.
- Four languages (DE, FR, IT, EN), src/lib/i18n-sign-out.ts.

### Tests and reproduction

- Unit and component tests (Vitest, always run).
- src/lib/sign-out.customer-auth.integration.test.ts: HTTP and
  database contract, opt-in
  (RUN_CUSTOMER_AUTH_INTEGRATION_TESTS=1), against the dev
  server on 127.0.0.1:3200 (test-mode guest checkout) or the
  HTTPS preview (CUSTOMER_AUTH_BASE_URL=https://localhost:3200,
  CUSTOMER_AUTH_TLS_CA=<certificate>, --testTimeout=120000:
  production builds rate-limit sign-ins; checkout is closed
  there without a Stripe key and the test checks that).
- e2e/sign-out-visual.e2e.ts (1440 / 768 / 390 / 360 px ×
  DE / FR / IT / EN) and e2e/sign-out.e2e.ts (functional
  regression), Playwright projects sign-out-chromium /
  -firefox / -webkit, one worker, opt-in
  (RUN_CUSTOMER_AUTH_INTEGRATION_TESTS=1,
  E2E_BASE_URL=https://localhost:3200, E2E_TLS_CA=<certificate>);
  skipped otherwise. Database side through
  e2e/support/customer-auth-bridge.mts (startBridge of the
  existing bridge protocol). Synthetic data only, exact removal.
- Local HTTPS production preview:
  scripts/customer-auth-preview-server.mts, 127.0.0.1:3200
  only, refuses to start unless the environment is the
  customer-auth-test one, NODE_ENV=production and not on Vercel.
  The browsers accept its short-lived certificate in isolated
  test contexts only; the tests first check that the server
  presents exactly that certificate. No curl -k, no global TLS
  bypass.
- Full commands: header of e2e/support/sign-out.ts.

### Security limitations

- Hiding is not erasing: data already received (RSC payload,
  Router Cache) stays in the browser's memory until the page
  reloads.
- Without BroadcastChannel and storage there is no instant
  cross-tab update: a visible stale page shows the previous
  customer's data for at most 45 s (measured 27–33 s).
- The 45 s maximum is not a real-time guarantee while the
  browser is suspended (timers stop); an answer to a check sent
  more than 45 s ago never shows data.
- pageshow with persisted (back/forward cache) checks at once,
  outside the backoff.
- A document created by a guard reload never reloads itself
  automatically: a further change needs the manual retry (data
  stays hidden).
- The session check deletes an expired session row (Better
  Auth); otherwise it writes nothing.
- Favorites and the cart stay on the device after sign-out
  (browser storage / cart cookie, not bound to the account).

### Not confirmed (BLOCKED)

- Real Safari and a real iPhone (Playwright WebKit is not a
  substitute).
- Real browser autofill.
- A really frozen tab; a real back/forward cache restore
  (pages are no-store); a real window focus event.
- cacheComponents / React Activity in the application (off;
  only in a component harness).

### Requirements before any Production deployment

- Separate owner approval; Vercel Preview first, with its own
  environment scope.
- Integration with OUT-UI-01 by merges only
  (feature/customer-auth → main → feature/outlet-foundation),
  then the full AUTH regression on the merged code; the
  platform pages' Account panel must be decided (see 09-progress
  AUTH 3.8).
- Migration compatibility as in AUTH-01 (AUTH adds no
  migration; OUTLET 16/17 apply first on the test project).
- BETTER_AUTH_SECRET set and identical on every instance (it
  keys the view binding); rotating it ends sessions and
  bindings.
- Trusted origins of the Preview and Production domains; the
  local preview origin is never trusted on Vercel.
- Hosted rate-limit policy (Stage 1.3) decided.
- Acceptance on Preview from a computer and a real iPhone
  (Safari), including the BLOCKED items above.
- Rollback plan.

## Supplement 2026-12-19 — Customer and User mapping

- Current state: a Store-scoped Customer (storeId + e-mail)
  is created at checkout; the global User with
  CustomerProfile comes from Better Auth. No link exists.
- Rule: link only through a verified CustomerIdentity
  (03-data-model.md §12); never by matching an unverified
  e-mail; guest order access stays behind the protected
  order access token.
- Store staff and center staff are separate from customer
  accounts; a customer never becomes staff implicitly.
- Decision on linking existing guest Customers: OPEN-003.
- The six BLOCKED items of AUTH 3.8 remain open.
