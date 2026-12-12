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
