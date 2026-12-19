# THE STORES Outlet — User Experience

- Document: OUTLET-UX
- Version: 1.0
- Status: Approved product direction
- Date: 2026-12-11
- Scope: Outlet
- Implementation status: Planned
- Related documents: README.md, 01-architecture.md,
  02-business-rules.md, 03-data-model.md

This document defines the target user experience.
It does not certify that the described functionality
has already been implemented or tested.

Business rules and data integrity requirements remain
authoritative. UX must not bypass security, inventory,
payment or tenant isolation requirements.

P0 means pilot requirements.
P1 means subsequent improvements.
P2 means future development.

## 01. Product goals and scope

THE STORES has three commercial directions:

- New.
- Outlet.
- Second Story.

The current development scope is Outlet only.

The existing New, Second Story and Virtual Styling
functionality must remain operational and unchanged
unless a separate change is explicitly approved.

The first objective is one complete independent
Outlet pilot store.

The pilot must become a reusable commercial product,
not a collection of store-specific implementations.

Every partner receives:

- An independent storefront.
- Individual name and branding.
- Individual domain configuration.
- Independent assortment.
- Independent inventory.
- Independent employees and permissions.
- Independent customers and orders.
- Business Center.
- Mobile Workspace.
- Access to approved publication channels.

Eligible partner products may also appear in the
shared THE STORES Outlet Marketplace.

A new store must not require a separate codebase.

The five primary product interfaces are:

1. Outlet Marketplace.
2. Individual Storefront.
3. Customer Account.
4. Business Center.
5. Mobile Workspace.

Onboarding and Platform Control Center support
the operation of these interfaces.

The central UX principle is:

Complex technology inside.
An exceptionally simple experience outside.

The pilot must be usable by customers with limited
experience of online shopping, including older users.

## 02. Existing interface audit

The existing application provides a valuable
visual and technical foundation.

Observed existing capabilities include:

- Shared storefront layout.
- Responsive header.
- Four-language storefront navigation.
- Product-line navigation.
- Product listing and search.
- Product cards.
- Product details.
- Variant selection.
- Cart.
- Checkout.
- Order details.
- Account navigation.
- Wishlist functionality.
- Store administration routes.
- Platform administration route.
- Existing Playwright test files.

The current storefront uses Unbounded and Manrope.
Existing CSS tokens include a white background,
dark foreground and red accent.

The existing product grid provides responsive
two-, three- and four-column layouts.

Existing product and cart screens must be improved
incrementally rather than replaced without reason.

The current account navigation is not evidence
of a complete authenticated customer account.

The current administration routes are not evidence
of a complete Business Center.

The following items form a consolidated UX backlog.
They are audit observations or improvement targets,
not a declaration of confirmed production defects.

### Design and storefront foundation

- UX-001: Centralize shared design tokens.
- UX-002: Support controlled partner typography.
- UX-003: Define Virtual Styling placement boundaries.
- UX-004: Prevent conflicting storefront hero sections.
- UX-005: Replace unnecessary hardcoded theme colors.
- UX-006: Review repeated storefront data loading.
- UX-007: Ensure predictable product-line navigation.
- UX-008: Validate tablet navigation.
- UX-009: Respect reduced-motion preferences.
- UX-010: Localize meaningful image alternatives.
- UX-011: Validate long translated banner content.
- UX-012: Verify all referenced design tokens.

### Product and shopping experience

- UX-013: Provide an accessible product image gallery.
- UX-014: Provide size guidance.
- UX-015: Display valid size and color combinations.
- UX-016: Expose selection state to assistive technology.
- UX-017: Display only valid comparative prices.
- UX-018: Show delivery and return information.
- UX-019: Include product images in the cart.
- UX-020: Localize cart variant descriptions.
- UX-021: Protect concurrent cart updates.
- UX-022: Provide cart error recovery.
- UX-023: Confirm changed prices and availability.
- UX-024: Support configured delivery and pickup.
- UX-025: Protect checkout draft personal data.
- UX-026: Provide a complete customer account.
- UX-027: Provide order history and tracking.
- UX-028: Provide an understandable return workflow.
- UX-029: Provide clear order confirmation.
- UX-030: Recover interrupted payment flows.

### Business operations and platform experience

- UX-031: Remove outdated Basic Auth login instructions.
- UX-032: Expand the limited administration navigation.
- UX-033: Provide administration locale switching.
- UX-034: Display the current user and role in the header.
- UX-035: Provide active administration navigation states.
- UX-036: Provide selectable analytics reporting periods.
- UX-037: Distinguish revenue, payments and refunds.
- UX-038: Count low-stock variants without duplicate location counts.
- UX-039: Provide actionable operational tasks.
- UX-040: Provide product administration search and pagination.
- UX-041: Provide product administration filters.
- UX-042: Provide product creation workflows.
- UX-043: Provide product image management.
- UX-044: Expand the limited product editor.
- UX-045: Provide barcode and QR identifier management.
- UX-046: Provide validated assortment import.
- UX-047: Provide controlled bulk product operations.
- UX-048: Replace direct stock editing with controlled inventory operations.
- UX-049: Improve wide product editing tables on mobile.
- UX-050: Handle empty product price ranges consistently.

### Cross-interface quality and scalability

- UX-051: Replace the fixed 100-order limit with pagination.
- UX-052: Provide order administration search.
- UX-053: Provide order reporting period filters.
- UX-054: Replace arbitrary manual order status changes.
- UX-055: Provide order picking and preparation workflows.
- UX-056: Provide order status and operation history.
- UX-057: Provide controlled return workflows.
- UX-058: Provide employee management.
- UX-059: Provide independent store onboarding.
- UX-060: Replace platform seed instructions with administration workflows.

The backlog must be reconciled with implementation
tasks before development begins.

## 03. Shared design system

### Platform identity

Preserve the established THE STORES visual identity.

Core color tokens:

- Background: #FFFFFF.
- Foreground: #111111.
- Accent: #C8102E.
- Accent foreground: #FFFFFF.
- Surface: #F5F5F4.
- Muted text: #6B6B6B.
- Border: #E6E6E6.

Typography:

- Unbounded for brand and selected display headings.
- Manrope for readable interface content.

Existing typography and navigation must not be
replaced without a justified design decision.

### Partner identity

Partner storefronts use the same functional
component system with controlled customization.

Supported customization targets:

- Store name.
- Logo.
- Brand colors.
- Approved typography options.
- Commercial hero.
- Store photographs.
- Category presentation.
- Contact information.
- Delivery and return information.
- Domain.
- Supported storefront locales.

Brand settings must pass accessibility validation.

The commercial policy for displaying
Powered by THE STORES remains a configurable
product decision requiring final agreement.

### Component system

Shared components include:

- Header and navigation.
- Search.
- Buttons and links.
- Form fields.
- Product cards.
- Product image gallery.
- Variant selectors.
- Price display.
- Availability indicators.
- Filters and sorting.
- Dialogs and drawers.
- Tables and pagination.
- Status indicators.
- Notifications.
- Loading states.
- Empty states.
- Error states.
- Confirmation screens.

All components must support keyboard interaction
where applicable and meaningful accessible names.

Do not communicate status using color alone.

### Business interface

Business Center uses a restrained operational
visual style with clear navigation, readable tables
and prominent daily actions.

The dark navigation concept is a design direction,
not an obligation to replace existing layouts
before implementation review.

## 04. Fifteen customer usability principles

- EASY-01: Modern and restrained visual design.
- EASY-02: Large, readable text.
- EASY-03: Understandable action labels.
- EASY-04: Minimal necessary purchase steps.
- EASY-05: Predictable navigation.
- EASY-06: High-quality product images and zoom.
- EASY-07: Clear size and color selection.
- EASY-08: Accurate product availability.
- EASY-09: Transparent prices and delivery costs.
- EASY-10: Guest checkout without mandatory registration.
- EASY-11: Minimum necessary checkout fields.
- EASY-12: Browser-assisted data entry where supported.
- EASY-13: Understandable errors and recovery actions.
- EASY-14: Simple order tracking.
- EASY-15: Easy access to customer support.

The customer must not need to understand technical
identifiers, payment states or internal inventory rules.

Avoid:

- Forced registration.
- Hidden charges.
- False urgency.
- Misleading discounts.
- Intrusive popups.
- Unnecessary animations.
- Tiny controls.
- Excessive form fields.
- Unexplained technical errors.
- Loss of valid entered information after errors.

The normal purchase journey is:

1. Find a product.
2. Select a suitable variant.
3. Add the product to the cart.
4. Select an available delivery method.
5. Provide necessary contact information.
6. Complete payment.
7. Receive confirmation and track the order.

Every step must provide a clear next action.

## 05. Outlet Marketplace

The Marketplace is the common public discovery
channel for approved Outlet products.

It must not expose private store information.

### P0 discovery capabilities

- Outlet landing page.
- Shared product catalog.
- Category navigation.
- Brand navigation.
- Search.
- Product filters.
- Sorting.
- Product details.
- Seller identification.
- Store profile or storefront link.
- Wishlist access.
- Clear availability and price information.

Only eligible products may be publicly displayed.

Publication must respect:

- Store lifecycle.
- Seller status.
- Product status.
- Product line.
- Channel permissions.
- Commercial eligibility.
- Applicable availability rules.

The Marketplace must not create a second independent
inventory balance for the same physical goods.

### Discovery and search

Search and filtering must use server-side data access
with appropriate indexes and pagination.

Filters must match valid product variants.

A price shown as available must correspond to an
eligible purchasable variant.

Search must not silently omit valid results because
of arbitrary application-side result limits.

### Marketplace purchase boundary

The initial pilot uses single-store purchasing.

Cross-store product discovery does not imply that
multi-store checkout is already supported.

Independent suborders, commissions, settlements
and unified multi-store payment remain P2.

## 06. Universal independent storefront

The storefront is a reusable product configured
for each independent partner.

### P0 page structure

- Home.
- Catalog.
- Categories.
- Brands.
- Collections.
- Offers.
- Search.
- Product details.
- Wishlist.
- Cart.
- Checkout.
- Order confirmation.
- Customer account.
- Order history.
- Returns.
- About the store.
- Contact information.
- Delivery and payment.
- Legal information.

### P1 extensions

- Loyalty features.
- Gift certificates.
- Personal recommendations.

These extensions require separate business rules
before implementation.

### Home page

The storefront home page should provide:

- Clear store identity.
- Accessible search.
- Main shopping navigation.
- Configurable commercial hero.
- Category discovery.
- Selected products and offers.
- Trust and service information.
- Contact and legal information.

Do not promise a delivery service, pickup option
or return condition that the store does not provide.

### Store independence

Each storefront must use its own:

- Store configuration.
- Catalog.
- Prices.
- Inventory.
- Employees.
- Customers and orders.
- Commercial policies.

Shared components must never weaken tenant isolation.

The first pilot must be completed before using
a second store to validate reusable onboarding.

## 07. Product details

The product page must help the customer make
an informed purchase without unnecessary effort.

Required information:

- Product title.
- Brand where applicable.
- Selling store.
- Current price in CHF.
- Valid comparative price where applicable.
- Applicable tax information.
- Product photographs.
- Selected size and color.
- Availability of the selected variant.
- Product description.
- Available product characteristics.
- Delivery information.
- Return information.

### Product image gallery

Support:

- Main product image.
- Additional images where available.
- Image selection.
- Zoom.
- Keyboard navigation.
- Touch interaction.
- Meaningful image alternatives.
- Stable layout during image loading.

### Variant selection

Size and color choices must be clearly labeled.

Unavailable combinations must be distinguishable
without relying exclusively on color.

The selected variant determines:

- Price.
- Availability.
- SKU.
- Relevant images where available.
- Quantity limits.

Provide size guidance when reliable size data exists.

Do not invent product measurements or size charts.

### Purchase action

The primary purchase action must be prominent.

Before adding a product to the cart, the server
must validate store, product, variant and availability.

The customer receives clear confirmation or an
understandable explanation of the required correction.

## 08. Shopping cart

The cart must clearly show what the customer
is purchasing and how much it will cost.

Each cart line should contain:

- Product photograph.
- Product name.
- Link to product details.
- Selected size and color.
- Unit price.
- Quantity.
- Line total.
- Availability information.
- Remove action.

Allow variant changes through a safe replacement
operation with renewed availability validation.

### Cart totals

Display:

- Product subtotal.
- Applicable delivery cost.
- Valid discounts.
- Applicable tax information.
- Final payable amount.

Tax must not be added twice.

All authoritative calculations use server-side
integer monetary amounts in rappen.

### Delivery selection

Show only methods configured for the store.

Home delivery and pickup must include applicable
costs and understandable conditions.

A delivery estimate is displayed only when supported
by reliable information.

### Cart consistency

Protect against:

- Duplicate cart lines.
- Concurrent update conflicts.
- Invalid quantities.
- Removed products.
- Changed prices.
- Unavailable variants.
- Incorrect store ownership.

Do not silently discard an unavailable item.

Explain the problem and provide a recovery action.

A cart is not a guaranteed inventory reservation.

## 09. Checkout and payment

Checkout must support purchasing without creating
a customer account.

Use a simple sequence:

- Cart.
- Delivery and contact information.
- Payment.
- Confirmation.

The final layout may combine steps when this
improves usability without hiding information.

### Customer information

Collect only information necessary for:

- Order processing.
- Payment.
- Delivery or pickup.
- Legally required commercial records.
- Customer communication.

Use meaningful labels and appropriate autocomplete
attributes where browser support exists.

Preserve valid entered information after recoverable
errors while protecting personal data.

Do not store payment card details in checkout drafts.

### Payment

Use the approved payment architecture.

The initial pilot uses Stripe Test.

Production must not permit simulated successful
payments or test credentials for real purchases.

Payment status is authoritative only after the
approved server-side verification process.

The interface must distinguish:

- Payment pending.
- Payment confirmed.
- Payment failed.
- Payment cancelled.
- Refund processing.
- Refund completed.

Do not present an unverified payment as successful.

### Recovery

Provide safe recovery for:

- Interrupted checkout.
- Failed payment.
- Expired payment session.
- Changed availability.
- Changed prices.
- Repeated requests.

Do not create duplicate orders or payment attempts
through repeated button presses.

## 10. Customer account

The account must remain simple and accessible.

Guest purchasing remains available.

### P0 account sections

- Overview.
- Orders.
- Order details.
- Delivery tracking.
- Wishlist.
- Saved addresses.
- Personal information.
- Returns.
- Refund status.
- Language.
- Notification preferences.
- Privacy controls.
- Help and support.

### Account overview

Show the latest relevant order and its current
customer-facing status.

Provide a prominent tracking action when available.

Do not expose internal payment identifiers,
database identifiers or technical state names.

### Authentication

Passwordless email-code authentication is the
preferred customer experience direction.

The final authentication implementation requires
security design and verification.

It must include appropriate expiry, rate limits,
replay protection and secure session handling.

Order access requires verified authorization.

Knowing an order identifier or email address
must not grant access to private order data.

A unified customer identity must not expose
one partner's customer data to another partner.

### P1 account extensions

- Repeat a purchase when items remain available.
- Availability notifications.
- Price reduction notifications.
- Loyalty features.
- Personal recommendations.

Notifications require appropriate user consent
and preference management.

## 11. Delivery and returns

### Delivery

Show the customer a clear progress sequence:

- Order received.
- Payment confirmed.
- Order prepared.
- Order dispatched or ready for pickup.
- Order delivered or collected.

The exact sequence depends on the fulfillment method.

Exceptional states must remain visible and clear.

Examples:

- Payment requires attention.
- Delivery delayed.
- Delivery unsuccessful.
- Order cancelled.
- Return in progress.

Dates and tracking information must be based on
verified operational or carrier data.

### Returns

Provide an understandable return request flow:

1. Select the eligible order.
2. Select items and quantities.
3. Provide required return information.
4. Choose an available return method.
5. Review applicable conditions.
6. Submit the request.
7. Track its progress.

Possible return methods depend on store policy.

Do not promise free returns or unconditional refunds.

Returned goods and refunded money are separate
business operations.

Refund amounts must be calculated and validated
by the approved financial service.

The customer must be able to distinguish a
submitted request from an approved or completed refund.

## 12. Business Center

Business Center is the operational workspace
of the independent store.

It must provide simple access to daily tasks
without sacrificing data integrity.

### Twelve primary sections

1. Overview.
2. Products.
3. Inventory.
4. POS.
5. Orders.
6. Customers.
7. Returns.
8. Finance.
9. Analytics.
10. Team.
11. Storefront.
12. Settings.

The primary section structure is P0.

Individual capabilities retain the priorities
defined in the business rules and data model.

### Overview

Display authorized and meaningful indicators:

- Sales.
- Orders.
- Available inventory.
- Orders requiring preparation.
- Low stock.
- Return requests.
- Operational exceptions.

Each indicator must have a defined calculation
and a relevant reporting period.

Do not mix turnover, payment receipts and profit.

Provide quick actions according to employee rights.

### Products

Provide:

- Server-side search.
- Search by title, SKU and barcode.
- Filters.
- Sorting.
- Pagination.
- Product creation.
- Variant management.
- Image management.
- Price management.
- Import preview.
- Import results.
- Label printing.
- Publication management.

A product list must support the pilot assortment
of at least 1000 SKU without loading everything
into the browser.

### Inventory

Display separately:

- Physical stock.
- Available stock.
- Temporary reservations.
- Committed order quantities.
- Unavailable stock.
- Incoming stock where supported.

Physical stock equals available stock plus
temporary reservations plus committed quantities
plus unavailable stock.

Incoming stock is not available physical stock.

Provide controlled workflows for:

- Receiving goods.
- Viewing movements.
- Reservation inspection.
- Authorized corrections.
- Reconciliation.
- Subsequent stocktake and transfer extensions.

Do not permit direct arbitrary balance changes.

### POS

The pilot POS experience must use the same
authoritative inventory service as online sales.

The workflow should support:

- Product identification.
- Variant verification.
- Quantity selection.
- Price confirmation.
- Approved payment recording.
- Sale completion.
- Commercial confirmation.

External POS integration is subject to its
separate technical and commercial requirements.

### Orders

Display understandable order, payment and
fulfillment information separately.

Provide:

- Order search.
- Filters.
- Order details.
- Preparation queue.
- Item verification.
- Fulfillment actions.
- Authorized cancellation.
- Return information.
- Relevant operation history.

Do not permit arbitrary financial status changes.

### Customers

Provide authorized customer search and order history.

Protect personal information and restrict access
to the current store's permitted customer records.

### Returns and finance

Separate physical return handling from financial
refund authorization.

Provide payment and refund information,
reconciliation and relevant audit history.

Finance is not a complete accounting system
unless separately specified and implemented.

### Analytics

Provide meaningful store-level operational reports.

Define each metric before implementation.

Do not show fabricated or misleading financial KPIs.

### Team

Support the approved roles:

- OWNER.
- MANAGER.
- STAFF.

Permissions and location assignments determine
available actions.

Managers receive delegated permissions.

Staff cannot grant themselves additional rights.

Sensitive payment settings and ownership transfer
remain protected owner operations.

### Storefront and settings

Provide controlled configuration of:

- Branding.
- Store information.
- Locales.
- Commercial content.
- Delivery.
- Pickup.
- Publication channels.
- Domains.
- Approved integrations.

Every sensitive action requires server authorization.

## 13. Mobile Workspace

The employee smartphone is an operational tool.

The initial implementation uses responsive web
technology rather than separate native applications.

### Main screen

Provide authorized shortcuts to:

- Product identification.
- Product search.
- Product creation.
- Stock receiving.
- New sale.
- Order preparation.
- Return handling.
- Stocktake when supported.

Display daily tasks relevant to the employee.

### P0 capabilities

- Responsive operational workspace.
- Search by SKU and barcode.
- Manual barcode entry.
- Product creation and editing.
- Photo upload.
- Stock receiving.
- Unified sale operation.
- Order preparation.
- Inventory viewing.
- Label printing workflow.

### P1 capabilities

- Camera barcode scanning.
- External scanner integration.
- Mobile stocktake.
- PWA installation.
- External POS integration.

### P2 capabilities

- AI-assisted product recognition.
- AI-assisted descriptions.
- RFID.

### Product digitization

The proposed workflow is:

1. Identify an existing barcode where available.
2. Capture product photographs.
3. Enter product information.
4. Define valid variants.
5. Configure authorized prices.
6. Record stock receipt.
7. Generate internal identifiers if needed.
8. Validate publication readiness.

Existing valid manufacturer barcodes should
be reused rather than unnecessarily replaced.

Mass digitization uses validated CSV or Excel import.

### Connectivity

Do not complete an unverified offline sale that
could conflict with an online reservation.

Provide clear connectivity errors and safe recovery.

The user must not mistake an unsynchronized
operation for a completed commercial transaction.

## 14. Partner onboarding

The onboarding objective is a new independent
store without copying or modifying application code.

### Eight onboarding stages

1. Owner registration and verification.
2. Store information and legal details.
3. Automatic isolated store creation.
4. Branding and storefront configuration.
5. Assortment digitization.
6. Commercial and operational configuration.
7. Readiness verification.
8. Controlled publication.

The onboarding process must be resumable.

### Automatic provisioning

Create or initialize:

- Store identity.
- Owner membership.
- Default HOUSE seller.
- Standard configuration.
- Storefront access.
- Business Center access.
- Mobile Workspace access.
- Temporary store address.

Create the primary location after required
location information has been validated.

Provisioning must be idempotent and protected
against duplicate stores and partial creation.

### Setup wizard

The proposed simplified setup includes:

- Store information.
- Branding.
- Locales.
- Delivery methods.
- Configuration review.

The complete production onboarding additionally
requires commercial and security verification.

### Launch readiness

- READY-01: Verified owner identity.
- READY-02: Verified required legal information.
- READY-03: Valid storefront configuration.
- READY-04: Valid assortment.
- READY-05: Valid prices and comparative prices.
- READY-06: Confirmed inventory.
- READY-07: Delivery and return configuration.
- READY-08: Verified payment configuration.
- READY-09: Valid employee permissions.
- READY-10: Verified required domain configuration.
- READY-11: Responsive storefront verification.
- READY-12: Successful test purchase.
- READY-13: Data protection verification.
- READY-14: Authorized publication.

Critical readiness checks must be server verified.

A manually checked box is not sufficient evidence
of payment, security or inventory readiness.

A custom domain is required only when applicable
to the agreed launch configuration.

### Onboarding targets

For prepared and validated source data:

- Initial registration: 5 to 10 minutes.
- Branding: 15 to 30 minutes.
- Basic configuration: 30 to 60 minutes.
- Import of prepared 1000 SKU: 15 to 60 minutes.
- Operational verification: 1 to 3 hours.

These are planning targets, not measured guarantees.

Physical digitization, payment verification,
domain configuration and legal checks may take longer.

## 15. Platform Control Center

Platform administrators require a central workspace
for operating THE STORES.

Provide authorized visibility into:

- Registered stores.
- Store lifecycle.
- Onboarding progress.
- Publication readiness.
- Domain configuration.
- Channel status.
- Technical exceptions.
- Integration health.
- Security events.
- Relevant audit records.

Store lifecycle changes require appropriate
authorization and audit history.

Platform administrators must not receive unrestricted
access to partner customer data merely because
they operate the platform.

Privileged access must follow the approved
authorization and data protection policies.

Platform administration must remain separate
from ordinary partner employee operations.

## 16. Responsive design

Required viewport widths in CSS pixels:

- 360.
- 390.
- 768.
- 1024.
- 1280.
- 1440.
- 1920.

The existing catalog grid is the starting point:

- Two columns at mobile widths.
- Three columns at tablet widths from 768.
- Four columns at desktop widths from 1024.

Validate card readability at each width.

Preserve the existing desktop header breakpoint
at 1280 unless an approved improvement requires
a different breakpoint.

### Desktop

Use available space effectively without excessive
line lengths or oversized product cards.

Business tables must remain readable and efficient.

### Tablet

Adapt navigation, forms, tables and action placement
to touch interaction and intermediate widths.

### Mobile

Prioritize:

- Readable content.
- Reachable actions.
- Touch-friendly controls.
- Predictable navigation.
- Safe-area support.
- Correct virtual keyboard behavior.
- Stable layouts.
- Clear purchase and operational actions.

Do not introduce horizontal page scrolling.

Where a data table genuinely requires two-dimensional
navigation, use an accessible contained alternative.

Test long names, long translations, large values,
empty results and error states.

All five primary interfaces require responsive
verification.

## 17. Accessibility and localization

The target accessibility standard is WCAG 2.2 AA.

Product-specific usability targets include:

- Main text generally 16 to 18 CSS pixels.
- Important buttons generally 48 to 56 pixels high.
- Touch targets generally at least 44 by 44 pixels.
- Normal text contrast at least 4.5 to 1.
- Large text contrast at least 3 to 1.
- Text enlargement to 200 percent.
- Reflow and zoom verification.
- Visible keyboard focus.
- Logical focus order.
- Accessible labels.
- Understandable validation messages.
- Screen reader compatibility.
- Reduced-motion support.

The 44-pixel target is a product usability goal,
not a statement that WCAG AA universally requires it.

Do not use color as the only status indicator.

Dialog focus management and keyboard escape
behavior must be verified.

### Localization

The four supported language targets are:

- German.
- French.
- Italian.
- English.

All customer-facing and operational interface
strings must support localization.

Localize:

- Navigation.
- Actions.
- Form labels.
- Validation messages.
- Status descriptions.
- Product options.
- Dates and numbers.
- Commercial information.
- Relevant notifications.

Use CHF as the pilot commercial currency.

Missing translations must not silently create
misleading product or legal information.

## 18. Performance

Core Web Vitals targets:

- LCP: at most 2.5 seconds.
- INP: at most 200 milliseconds.
- CLS: at most 0.1.

Evaluate field metrics at the 75th percentile
when sufficient real-user data is available.

Use appropriate laboratory measurements before launch.

Server performance targets:

- Catalog p95: at most 300 milliseconds.
- Search p95: at most 500 milliseconds.

The test environment, dataset, cache conditions,
network conditions and concurrency must be defined
before interpreting these targets.

Assortment targets:

- Pilot: at least 1000 SKU.
- Scalability verification: 100000 SKU test dataset.

Use:

- Server-side pagination.
- Appropriate database indexes.
- Optimized product images.
- Stable image dimensions.
- Controlled preloading.
- Appropriate caching.
- Bounded queries.
- Efficient data fetching.

Performance optimizations must not expose private
data or return incorrect stock information.

No performance target is considered achieved
without recorded measurements.

## 19. Easy Shopping Test

The pilot must undergo practical usability testing.

Initial acceptance target:

Five participants of different ages, including
older participants with limited online shopping
experience, independently complete a test purchase.

Use demonstration products and test payments.

### Seven participant tasks

- TEST-01: Find a requested product.
- TEST-02: Select a suitable variant.
- TEST-03: Add the product to the cart.
- TEST-04: Choose an available delivery method.
- TEST-05: Enter required customer information.
- TEST-06: Complete a test payment.
- TEST-07: Find the resulting order information.

Target: five out of five participants complete
the journey without assistance.

Record:

- Completion result.
- Confusing actions.
- Navigation problems.
- Validation problems.
- Unnecessary steps.
- Accessibility problems.
- Participant feedback.

Do not collect unnecessary personal information.

Five successful participants are an initial
acceptance signal, not proof of universal usability.

Correct observed problems and repeat testing.

## 20. UX Quality Gate

Every implemented page must pass the relevant
checks before acceptance.

- QG-01: Approved design direction.
- QG-02: Seven responsive viewport widths.
- QG-03: Four supported languages.
- QG-04: Touch interaction.
- QG-05: Keyboard interaction.
- QG-06: Screen reader compatibility.
- QG-07: Text and control contrast.
- QG-08: Text enlargement to 200 percent.
- QG-09: No unintended content clipping.
- QG-10: No unexpected browser console errors.
- QG-11: Correct loading state.
- QG-12: Correct empty state.
- QG-13: Understandable error handling.
- QG-14: Correct business logic.
- QG-15: Correct authorization.
- QG-16: Performance verification.
- QG-17: Relevant automated tests.
- QG-18: Manual usability verification.

These UX checks complement the technical quality
gates in the architecture and data model.

They do not replace:

- Prisma validation.
- TypeScript validation.
- ESLint.
- Unit tests.
- Database integration tests.
- Tenant isolation tests.
- Concurrency tests.
- Payment security tests.
- End-to-end tests.
- Security review.
- Production build verification.
- Migration review.

Record actual results and unresolved findings.

A checklist is not evidence of completed tests
unless supported by verification results.

## 21. Future Virtual Fitting Room

Priority: P2.

Implementation is explicitly outside the
current Outlet pilot scope.

The future concept includes:

- A personal virtual mannequin.
- User-controlled body measurements.
- Adjustable body proportions.
- Virtual clothing combinations.
- Products from different partner stores.
- Saved outfits.
- Size recommendations.
- Purchase links to eligible products.
- Future AI-assisted styling.

Potential future product data requirements:

- Brand size charts.
- Actual garment measurements.
- Material characteristics.
- Product images from multiple angles.
- Product and variant identifiers.
- Colors and garment characteristics.
- Current availability.

Visual outfit representation and accurate fit
prediction are different technical challenges.

Do not promise accurate garment fit without
validated measurements and tested methods.

Personal body measurements require a dedicated
privacy and consent design.

The current architecture should remain extensible
without introducing unnecessary speculative models.

Preserve existing Virtual Styling functionality.

Do not implement a new fitting room during
the current Outlet pilot.

## 22. Acceptance and implementation boundaries

The Outlet UX direction is accepted when its
documented requirements are consistent with the
approved architecture and business rules.

Implementation acceptance requires actual
functional and technical verification.

The pilot must demonstrate:

- A complete independent Outlet storefront.
- A clear and accessible shopping journey.
- Guest checkout.
- Correct product and variant information.
- Transparent prices.
- Verified test payment processing.
- Secure order access.
- Correct inventory operations.
- Authorized Business Center workflows.
- Responsive Mobile Workspace.
- Controlled Marketplace publication.
- Store-specific branding and configuration.
- Verified tenant isolation.
- A repeatable onboarding process.

A second independent test store must demonstrate
that the shared product can be configured without
duplicating application code.

### Development process

For each implementation task:

1. Audit the existing implementation.
2. Define the required behavior.
3. Review architecture and business rules.
4. Agree the design.
5. Implement one controlled change.
6. Run relevant verification.
7. Correct discovered problems.
8. Record results and obtain acceptance.

Work through the terminal one step at a time.

Do not introduce temporary security bypasses.

Do not modify production data, execute production
migrations or deploy to Production without
separate explicit approval.

Do not expose credentials in terminal reports.

Preserve existing New, Second Story and
Virtual Styling behavior.

### Remaining implementation decisions

- Exact final visual layouts.
- Customer authentication implementation.
- Unified customer identity boundaries.
- Store-specific branding restrictions.
- Powered by THE STORES commercial policy.
- Delivery and pickup configurations.
- Store return policies.
- Payment provider configuration.
- External POS compatibility.
- Scanner and printer compatibility.
- Performance test conditions.
- Final user testing participants.

Resolve these decisions before the affected
functionality is implemented or commercially launched.

End of document.

## Appendix A — Additional UX requirements

The following requirements are retained from the expanded UX design.

They supplement the original audit register and do not replace UX-001 through UX-060.

Implementation priorities remain governed by the approved business rules and roadmap.

- UX-EXT-001: Provide a useful operational dashboard.
- UX-EXT-002: Show actionable operational tasks.
- UX-EXT-003: Provide paginated product administration.
- UX-EXT-004: Provide product creation workflows.
- UX-EXT-005: Support product identifiers and search.
- UX-EXT-006: Provide validated assortment import.
- UX-EXT-007: Provide product label printing.
- UX-EXT-008: Display inventory states separately.
- UX-EXT-009: Provide controlled inventory operations.
- UX-EXT-010: Display inventory movement history.
- UX-EXT-011: Separate order and payment states.
- UX-EXT-012: Provide order preparation workflows.
- UX-EXT-013: Provide controlled return workflows.
- UX-EXT-014: Provide payment reconciliation interfaces.
- UX-EXT-015: Provide employee management.
- UX-EXT-016: Provide permission-aware navigation.
- UX-EXT-017: Provide storefront configuration.
- UX-EXT-018: Provide publication channel controls.
- UX-EXT-019: Provide mobile operational shortcuts.
- UX-EXT-020: Provide mobile product identification.
- UX-EXT-021: Provide shared Marketplace discovery.
- UX-EXT-022: Clearly identify the selling store.
- UX-EXT-023: Preserve store-specific commercial terms.
- UX-EXT-024: Support independent partner branding.
- UX-EXT-025: Provide resumable store onboarding.
- UX-EXT-026: Provide server-verified launch readiness.
- UX-EXT-027: Provide central platform administration.
- UX-EXT-028: Establish accessibility acceptance criteria.
- UX-EXT-029: Establish responsive acceptance criteria.
- UX-EXT-030: Establish measurable UX quality gates.

## Appendix B — Integration priority clarification

This appendix governs implementation priorities
where earlier UX descriptions cover both
pilot and future functionality.

It does not remove approved UX requirements.

### P0 — Swiss pilot

- Configured domestic delivery.
- Server-calculated shipping prices.
- Transparent final order totals.
- Supported delivery method selection.
- Customer order history and status.
- Operational tasks derived from business data.
- Manual fulfillment and handover confirmation.
- Clear return instructions.
- Controlled goods and financial returns.

### P1 — Expanded integrations

- Pickup location selection.
- Local delivery.
- International shipping.
- Advanced shipping rates.
- Carrier integrations.
- Shipment tracking.
- Automated transactional email.
- Push and SMS notifications.
- Notification preferences.
- Automated commercial documents.

Availability and price-change subscriptions
require appropriate consent and implementation
of the notification infrastructure.

### P2 — Future commerce

- Multi-currency commerce.
- Multi-store shipping optimization.
- Advanced marketing automation.
- WhatsApp Business integration.

### Acceptance clarification

UX-024 and UX-027 remain valid requirements.

EASY-14 and TEST-04 apply to the capabilities
available in the relevant release.

The P0 pilot must display authoritative order
status without promising unavailable carrier
tracking or pickup services.

A delivery option must not appear at checkout
unless configured, supported and authorized.

BR-097 and BR-098 retain their approved
P1 priorities.

International destinations must remain disabled
until commercial, legal, tax and operational
requirements are verified.

## Supplement 2026-12-19 — Outlet center page, availability and Reserve & Collect

Status: PROPOSED. Decisions: ADR-INDEX-024, ADR-INDEX-026,
ADR-INDEX-027, OPEN-009. Existing UX, EASY, TEST and
UX-EXT identifiers and the accepted navigation
(ADR-INDEX-022) are unchanged.

### Outlet center page

- Reached from Outlet → Stores; no new bottom-bar entry.
- Shows only participating shops whose Store and
  publication are eligible on the server.
- Confirmed center information only: address, hours,
  map link, services. No invented offers or partnerships.
- Each shop links to its existing storefront route.

### Availability on product pages

- Availability is shown for the selected size and colour
  at a named shop, using the freshness classes of
  05-integrations.md, Supplement 2026-12-19.
- Buttons appear only for allowed actions; a disabled
  state explains why in plain language.
- Loading, error and "not confirmed" states are distinct
  from "sold out".

### Reserve & Collect — customer

PROPOSED (ADR-INDEX-027); outside the mandatory launch
path (07-roadmap.md §28.4).


1. Select size and colour, see the shop, hours, price,
   hold time and "pay in the shop".
2. Reserve as guest (e-mail and phone) or signed in.
3. Confirmation screen and message with the reservation
   code, shop address and deadline; for request mode the
   message says that the shop confirms first.
4. Status in the Account for signed-in customers; guests
   use a protected link, not an order number alone.
5. Cancel at any time before pickup.

### Reserve & Collect — shop staff

- Incoming requests and reservations with deadlines.
- Confirm, reject (with reason), mark ready, hand over
  after code check, mark not collected.
- Works on a phone at the counter; four languages;
  permissions from StoreMembership.

### Acceptance

- Easy Shopping Test scenario added for the pilot:
  find a size in a named shop and reserve it without
  help; 5/5 participants.
- Real iPhone Safari, desktop, Chromium, Firefox, WebKit;
  320–1920 px; DE, FR, IT, EN.
