# THE STORES — Storefront refinement

Date: 2026-12-12.
Branch: refinement/product-detail-responsive.
Base commit: 2e5ee5b.
Environment: Local DEV.

## 01. Scope

Refinement of the existing storefront product detail
page, cart and related navigation.

This work is separate from the 219-task Outlet roadmap.
No Outlet roadmap task is marked VERIFIED by this report.

## 02. Product detail page

- Responsive product image sizing.
- Full product image within the desktop viewport
  where available viewport height permits.
- Interactive product gallery.
- Vertical thumbnails on desktop and tablet.
- Fullscreen product image viewer.
- Desktop viewer without navigation arrows.
- Mobile viewer with bottom navigation controls.
- Existing product variants and pricing logic preserved.
- Shared catalog image component preserved.

## 03. Cart interface

- Product photographs and product links.
- Responsive product rows.
- Clear product names and variant information.
- Quantity controls and removal actions.
- Fintech-style order summary.
- Sticky summary on supported desktop widths.
- Clear subtotal, shipping, VAT and total.
- Existing monetary calculations preserved.
- Responsive layout from 320px.
- German, French, Italian and English.
- Stable saving indicator without shifting product rows.

## 04. Cart reliability

- Optimistic quantity updates.
- Serialized cart update queue.
- Revision-aware update handling.
- Saving and error states.
- Retry mechanism.
- Navigation guards on integrated storefront links.
- Checkout blocked while relevant changes are unsaved.
- Beforeunload protection within browser limitations.
- Maximum 50 distinct cart variants.
- Conservative 3800-byte serialized cookie budget.
- Cookie schema validation before writing.
- Active product and Store filtering in cart count.
- Cancellation restoration capacity preflight.

Cart storage remains cookie-based.
This is not the future inventory reservation engine.

## 05. Regression corrections

- Removed outline-color animation from line switcher.
- Preserved New / Outlet / Second Story visual order.
- Preserved Outlet default selection.
- Stabilized mobile hero translations with StableText.
- Removed measured 32px cart row displacement.
- Preserved visible and accessible saving feedback.

## 06. Recorded test evidence

Final verified results from 2026-12-12, Local DEV:

| Check | Result |
|---|---|
| TypeScript | PASS |
| Full ESLint | PASS |
| Vitest | 162/162 PASS, 23 files |
| Selected Chromium regression | 57/57 PASS |
| Latest cart Chromium suite | 4/4 PASS |
| Cart responsive combinations | 48/48 PASS |
| Cart geometry combinations | 20/20 PASS |
| Git diff check | PASS |
| Final complete selected regression | PASS |

Responsive coverage:
320, 360, 390, 430, 767, 768, 1023, 1024,
1280, 1440, 1920 and 2560 CSS pixels.

Geometry coverage:
320, 390, 768, 1024 and 1440 CSS pixels,
each in four storefront languages.

Geometry checks cover selected states, not every frame.
Visual acceptance of cart and saving stability confirmed
by the user.

## 07. Commercial release blockers

### SF-PAY-001 — P0 — OPEN

Customer order ownership and authorization boundaries
require dedicated implementation and security tests.

### SF-PAY-002 — P0 — OPEN

Cancellation must be coordinated with Stripe session
expiration, payment state and concurrent webhook events.

### SF-PAY-003 — P0 — OPEN

Webhook cancellation must validate the expected payment
provider and payment reference before releasing stock.

Cart restoration capacity checks do not resolve these
payment lifecycle and authorization risks.

Commercial release remains blocked.

## 08. Remaining technical verification

- Safari and WebKit regression.
- Forced save failure and Retry browser tests.
- Real PostgreSQL integration in an isolated environment.
- Multi-tab and browser back/forward navigation behavior.
- Automatic continuation of blocked navigation.
- Cart count query performance.
- Explicit feedback for all server-side capacity failures.
- Cancellation restoration and payment race tests.
- Vite configuration compatibility warning.
- Landscape and additional product-type coverage.
- Production build and deployment verification.

Beforeunload behavior is browser-dependent.
Navigation guards do not guarantee all navigation paths.

## 09. Future UX improvements

- Variant-specific product photographs.
- Product gallery zoom and mobile swipe refinements.
- Size guide and product details.
- Change size or color directly in the cart.
- Delivery estimates and return information.
- Outlet savings presentation.
- Delivery and pickup selection.
- Further Header visual review.

Digital Studio remains a separate planned internal module.
Its approved concept is recorded in the Outlet
integration and decision documents.

## 10. Release boundary

No commercial readiness claim.
No new database migration.
No authorized Production data changes.
No deployment or push authorized by this report.

Final local commit requires explicit user approval.

## 11. Checkout refinement

Date: 2026-12-13.
Branch: refinement/checkout-experience.
Base commit: 3b53586.
Environment: Local DEV and isolated PostgreSQL integration.

This section supplements the historical report above.
Earlier results and release boundaries remain historical
records and must not be interpreted as current status.

### 11.1. Checkout interface

- Responsive checkout layout from 320 CSS pixels.
- Desktop form and order summary side by side.
- Collapsible order summary below desktop breakpoint.
- Consistent field sizing and responsive spacing.
- German, French, Italian and English.
- Optional international telephone number.
- Country-aware telephone formatting and validation.
- Swiss and Liechtenstein delivery configuration.
- Independent telephone and delivery country selection.
- Client-side and server-side field validation.
- Accessible validation feedback and error focus.
- Cart and checkout monetary summary consistency.
- Responsive Header correction.

### 11.2. Checkout draft and navigation

- Store-scoped sessionStorage checkout draft.
- Explicit field whitelist and storage size limits.
- Preservation during supported cart and locale navigation.
- Explicit checkout reload resets the draft.
- Early input and hydration race protection.
- Checkout-attempt-bound draft cleanup.
- Independent browser-tab draft coverage.
- No payment card information stored in the draft.

### 11.3. Order security and idempotency

- Signed Store-scoped order access credentials.
- HTTP-only order access cookies.
- Signed checkout identity with expiration.
- Checkout identity bound to the cart attempt.
- Canonical checkout fingerprint.
- Transaction-level PostgreSQL advisory lock.
- Unique Store and checkout key constraint.
- Duplicate checkout detection and conflict handling.
- Server-side validation of order creation inputs.
- Store-scoped order and cancellation access.
- Read-only order confirmation rendering.

### 11.4. Payment lifecycle

- Stable Stripe session idempotency key.
- Shared payment request construction.
- Validated payment return origin.
- Interrupted payment session recovery.
- Payment session identity and amount validation.
- Stripe webhook signature verification.
- Payment provider and reference validation.
- Conditional and atomic payment state transition.
- Protection against test payment overwriting Stripe binding.
- Payment-aware cancellation and stock restoration.
- Separate pending, paid, fulfilled, cancelled and
  refunded order presentation.
- Cart cleanup only after confirmed eligible order status
  and matching checkout attempt.

Stripe behavior has been tested through local automated
tests and mocked provider responses.

Actual Stripe Test and Live provider acceptance has not
been performed. Commercial payment activation is blocked.

### 11.5. Inventory consistency

- Transactional stock reservation.
- Conditional inventory quantity updates.
- Exact stock allocation recorded on OrderItem.
- Restoration to original inventory locations.
- Stable inventory update ordering within checkout.
- Concurrent checkout and cancellation tests.
- Rollback when an order cannot reserve required stock.
- Protection against repeated stock restoration.

This implementation is not the complete future
Inventory Engine, inventory ledger or Native POS.

### 11.6. Data model and migrations

Order additions:

- checkoutKey: nullable String.
- checkoutFingerprint: nullable String.
- paymentExpiresAt: nullable DateTime.
- paymentOrigin: nullable String.
- Unique constraint on storeId and checkoutKey.

OrderItem addition:

- stockAllocation: nullable Json.

New migrations:

- 20261212222500_order_checkout_idempotency.
- 20261212233000_order_item_stock_allocation.

Official Neon DEV schema was migrated with authorization.
All eleven repository migrations were confirmed applied
in DEV during the recorded environment verification.

Production and Preview migration compatibility must
be checked independently before deployment.

### 11.7. Environment and infrastructure

- Next.js 16.4.6.
- React 19.3.0.
- Prisma 7.10.1.
- PostgreSQL on Neon.
- Better Auth.
- Stripe integration.
- Vitest and Playwright.

Official DEV database configuration restored.
PostgreSQL SSL mode: verify-full.
Previous local environment configuration backed up.
Credentials are excluded from documentation.

Integration tests executed in a separate temporary
schema-only Neon branch with synthetic records.

The integration fixture cleanup was verified against
nine application tables.

The temporary integration branch is scheduled to expire
on 2026-12-15 at 18:29:47 UTC.

The current integration test environment guard is
branch-specific and requires a reusable configuration
before routine future integration testing.

### 11.8. Recorded technical acceptance

| Check | Result |
|---|---|
| Prisma Validate | PASS |
| Prisma Generate | PASS during DEV preparation |
| TypeScript | PASS |
| Full ESLint | PASS |
| Vitest unit regression | 1232/1232 PASS, 53 files |
| Isolated PostgreSQL integration | 16/16 PASS |
| Checkout Chromium and WebKit regression | 102/102 PASS |
| Local next build | PASS |
| Static page generation | 14/14 PASS |
| Git diff check | PASS |

Total successful executions across the final recorded
unit, integration and Checkout browser suites: 1350.

The default unit run intentionally skipped the sixteen
database integration tests, which were executed separately.

The Checkout browser suite is not a complete platform
browser regression.

An earlier responsive regression had one navigation
timeout; targeted repetition passed. The exact cause
was not established.

Local next build passed. The official npm run build
script was subsequently verified on 2026-12-13:
Prisma Client generation and Next.js build both passed.

No independent security audit, load acceptance,
full accessibility certification or commercial payment
acceptance is claimed.

### 11.9. Previous payment blockers

| ID | Current implementation status |
|---|---|
| SF-PAY-001 | Implemented; local security tests passed |
| SF-PAY-002 | Implemented; local cancellation and concurrency tests passed |
| SF-PAY-003 | Implemented; local webhook validation tests passed |

Commercial acceptance remains pending.
External payment integration must be verified before
these risks can be considered fully accepted.

### 11.10. Remaining risks and technical debt

- Actual Stripe Test integration and webhook delivery.
- Payment reconciliation and automatic recovery of
  expired or interrupted payment attempts.
- Legacy orders without exact stock allocation.
- Administrative absolute stock updates can conflict
  with concurrent checkout reservations.
- Unified inventory operation service and ledger.
- Inventory contention may cause conservative
  out-of-stock rejection despite alternative stock.
- Complete cross-operation lock and retry policy.
- Checkout identity expiration and recovery edge cases.
- Concurrent browser-tab cart restoration and cleanup.
- Complete no-JavaScript checkout lifecycle acceptance.
- Manual visual review of remaining locale combinations.
- Production proxy and canonical origin verification.
- Reusable isolated integration test provisioning.
- Vite configuration compatibility warning.
- Complete application regression and performance review.
- Preview and Production environment verification.

These items require explicit review and acceptance.
No temporary financial or security bypass is authorized.

### 11.11. Future product direction

Preserve the approved shared platform architecture.

Proposed additional product capability:

- Independently deployable single-store solution.
- Shared reusable commerce and inventory core.
- Dedicated Store owner dashboard.
- Configurable branding, domain and integrations.
- Independent client infrastructure where required.
- Product management, Digital Studio and stock control.
- Unified online and offline inventory operations.
- Orders, customers, employees and financial analytics.

This is a proposed deployment model, not an approved
replacement of existing Outlet architecture decisions.

The independent deployment model requires a separate
architecture decision and portability acceptance.

Preserve all 219 Outlet roadmap tasks and priorities.
Reuse existing implementation after requirement mapping.
Do not duplicate completed development.

### 11.12. Release status

Local Checkout technical acceptance: recorded.
Commercial readiness: NOT ACCEPTED.
Stripe provider acceptance: DEFERRED.
Vercel Preview acceptance: NOT RUN.
Production deployment acceptance: NOT RUN.

Final Git audit, explicit commit authorization and
environment-specific deployment acceptance remain pending.

No Production migration, push or deployment is
authorized by this report.

## 12. Responsive storefront experience refinement

Date: 2026-12-13.
Branch: refinement/storefront-experience-v2.
Base commit: 6e7edb4.

### 12.1. Implementation

- Responsive mobile hero typography and spacing.
- Viewport-height-specific mobile layout rules.
- New mobile WebP banner with 12:7 aspect ratio.
- Image dimensions: 1440 x 840 pixels.
- Approximate image size: 71 KB.
- Full image preserved using object-contain.
- Original banner assets retained.
- Tablet banner and line switcher spacing refined.
- Desktop first-screen composition refined.
- Existing New, Outlet and Second Story logic retained.
- Existing translation bindings retained.
- Product catalog and commerce logic unchanged.
- No database schema or migration changes.

### 12.2. Visual acceptance

Mobile viewport review:

- 320 x 568.
- 375 x 667.
- 390 x 652.
- 390 x 776.
- 390 x 844.
- 430 x 932.

Tablet and desktop viewport review:

- 768 x 1024.
- 820 x 1180.
- 1024 x 768.
- 1280 x 800.
- 1440 x 900.

Acceptance is based on available screenshots and
operator confirmations, not automated visual tests.

### 12.3. Technical acceptance

| Check | Result |
|---|---|
| TypeScript | PASS |
| Full ESLint | PASS |
| Unit test files | 53 PASS |
| Unit tests | 1232 PASS |
| Failed tests | 0 |
| Database integration tests | 16 skipped |
| Production build | PASS |
| Static page generation | 14/14 PASS |
| Git diff check | PASS |

### 12.4. Remaining limitations

- Final 1920 x 1080 visual review not recorded.
- Partial catalog heading visible at 1024 x 768.
- Catalog visibility varies across tablet viewports.
- Full first-screen isolation is not universally accepted.
- Remaining locale-specific visual review pending.
- Fresh browser regression not executed in this run.
- Real-device verification pending.
- Vite configuration compatibility warning remains.
- Commercial payment acceptance remains pending.

### 12.5. Release status

Local technical checks: PASS.
Operator visual review: recorded with limitations.
Git publication: PENDING.
Vercel Production acceptance: PENDING.

This refinement does not authorize database migrations,
environment changes or payment activation.

All previous architecture decisions and outstanding
commercial acceptance requirements remain binding.

## 13. Mobile hero spacing refinement

Date: 2026-12-14.
Branch: refinement/mobile-hero-spacing.
Base commit: 2dda0d7.

Scope:
- Refine mobile hero vertical spacing.
- Reduce excessive space above bottom navigation.
- Preserve existing hero image and typography.
- Preserve tablet and desktop layouts.
- No database, checkout or payment logic changes.

Visual evidence (Italian Outlet, local browser):
- 390x700: full banner, approximately 27px bottom gap.
- 390x844: approximately 18px gap in prior iteration;
  applicable layout rules preserved in final adjustment.
- 430x932: full banner, approximately 19px bottom gap.
- No catalog visible on the inspected first screens.

Technical verification:
- TypeScript: PASS.
- Full ESLint: PASS.
- Vitest: 1232 passed, 16 skipped.
- Production build: PASS.
- Static page generation: 14/14 PASS.
- Git diff check: PASS.

Limitations:
- Visual distances are screenshot estimates.
- Real iPhone Safari acceptance remains pending.
- Full browser regression was not rerun.
- Existing Vite compatibility warning remains.
- Tall mobile screens retain internal whitespace.
- Short-screen adjustment is height-specific.

GitHub and Vercel publication remain pending.
No Outlet roadmap task status is changed.
Commercial payment readiness remains unaccepted.

## 14. Production release and mobile acceptance

Date: 2026-12-14.
Release commit: dff402c.
Branch: main.

Production deployment:
- Provider: Vercel.
- Deployment ID: dpl_BeNbabG9JaM4KhFajvRWTKXN6fS8.
- Status: Ready.
- Published: 2026-12-14 10:23:49 CET.
- Build duration: 29 seconds.
- Public domain: https://thestores.vercel.app.
- Public storefront: HTTP 200.

Real-device visual acceptance:
- Device: iPhone.
- Browser: Safari.
- Locale: Italian.
- Storefront line: Outlet.
- Hero image fully visible.
- Bottom spacing reduced.
- Bottom navigation visible.
- No visible element overlap.
- Catalog remains outside the inspected first screen.
- Current mobile layout accepted by project owner.
- Further refinement explicitly requested.

Technical verification:
- TypeScript: PASS.
- Full ESLint: PASS.
- Unit tests: 1232 passed.
- Integration tests: 16 skipped in this run.
- Production build: PASS.
- Static page generation: 14/14 PASS.
- Git diff check: PASS.
- GitHub main synchronized.

Limitations:
- Acceptance applies to the inspected device and state.
- Full cross-browser regression was not rerun.
- All-device and all-locale acceptance remains pending.
- One public request measured 6.923124 seconds.
- This single measurement is not a performance benchmark.
- No database or payment configuration changes.
- Commercial payment readiness remains unaccepted.

Status: ACCEPTED FOR CURRENT SCOPE.


## 15. Mobile Experience 3.0

Status: PLANNED.
Implementation: NOT STARTED.
Approved direction: further mobile experience refinement.

Strategic objective:
Deliver a premium, responsive, accessible and reliable
shopping experience with measurable competitive advantages.

### Planned improvements

| ID | Improvement | Priority | Status |
|---|---|---|---|
| MOB-301 | Refine vertical spacing and visual balance | HIGH | PLANNED |
| MOB-302 | Improve responsive layout across screen sizes | HIGH | PLANNED |
| MOB-303 | Verify real iOS and Android devices | HIGH | PLANNED |
| MOB-304 | Improve first-screen loading performance | HIGH | PLANNED |
| MOB-305 | Optimize image delivery and visual quality | HIGH | PLANNED |
| MOB-306 | Refine responsive typography | MEDIUM | PLANNED |
| MOB-307 | Verify DE, FR, IT and EN layouts | HIGH | PLANNED |
| MOB-308 | Conduct competitor experience benchmarking | HIGH | PLANNED |
| MOB-309 | Audit WCAG 2.2 AA accessibility | HIGH | PLANNED |
| MOB-310 | Establish automated browser regression coverage | HIGH | PLANNED |

### Proposed acceptance targets

- Responsive coverage: 320px to 1920px.
- No unintended horizontal overflow.
- No overlapping or clipped essential controls.
- Correct safe-area and dynamic viewport handling.
- Full hero visibility on supported mobile layouts.
- Consistent navigation across supported devices.
- LCP: <= 2.5 seconds.
- INP: <= 200 milliseconds.
- CLS: <= 0.1.
- Lighthouse mobile performance: >= 90.
- Accessibility target: WCAG 2.2 AA.
- No regression in catalog, wishlist, cart or checkout.
- No regression in security or store isolation.

Targets are proposed acceptance criteria, not measured results.
Final criteria require baseline measurements and approval.

### Implementation rules

- Establish a measurable baseline before modifications.
- Research and compare leading competitors.
- Preserve existing working functionality.
- Work incrementally with verification after each step.
- Avoid temporary workarounds and unnecessary dependencies.
- Use DEV before Production.
- Require explicit release approval.
- Record evidence and limitations after every stage.

### Roadmap governance

- This is a supplementary improvement backlog.
- Existing Outlet roadmap remains unchanged.
- No existing roadmap task is marked VERIFIED.
- No implementation is authorized by this document alone.
