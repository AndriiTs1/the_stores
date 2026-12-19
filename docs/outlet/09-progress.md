# THE STORES Outlet - Implementation Progress

Status: Foundation active; repository architecture audit recorded.
Scope: Outlet and controlled partner expansion.
Original baseline commit: 64e3856d24685dba13f02d5380c8ccc14dfcd44d

## 01. Current project state

- Nine original architecture documents retained.
- Supplemental Discovery Architecture recorded.
- 100 business rules.
- 70 proposed data model specifications.
- 297 quality register identifiers.
- 219 implementation tasks.
- Repository architecture audit completed on 2026-12-14.
- Full implementation requirement coverage: NOT VERIFIED.
- Documentation approval does not prove implementation.
- No Production or migration authorization.

## 02. Active development version

- Current version: V0.1 Foundation.
- Active implementation task: NONE (ROAD-FOUND-13 / OUT-2.4 paused, not accepted).
- Next planned task: ROAD-FOUND-13 (OUT-2.4), pending owner approval (§23).
- Status updated 2026-12-19 (§23); earlier entry "Next planned task: ROAD-FOUND-03" is superseded.
- Customer navigation concept accepted.
- Supplemental technical specification remains proposed.
- Preserve existing New, Second Story and Virtual Styling.

## 03. Complete implementation register

| Status | Count |
|---|---:|
| PLANNED | 203 |
| IN_PROGRESS | 1 |
| BLOCKED | 0 |
| IMPLEMENTED | 13 |
| VERIFIED | 2 |
| DEFERRED | 0 |

Verified roadmap completion: 2 of 219 tasks (updated 2026-12-19, §23).
IMPLEMENTED means acceptance pending; "Partial baseline" in the evidence column
marks existing code that does not complete the task.
This is not a measurement of existing application functionality.

### V0.1 Foundation

Tasks: 18.

| Task ID | Original roadmap task | Status | Evidence |
|---|---|---|---|
| ROAD-FOUND-01 | Repeat the current repository and architecture audit | VERIFIED | 2026-12-14 architecture audit; section 19; 10-discovery-architecture.md |
| ROAD-FOUND-02 | Create a dedicated development branch | VERIFIED | feature/outlet-foundation at 1c44335 |
| ROAD-FOUND-03 | Prepare isolated development and test environments | PLANNED | Partial baseline: guarded test databases customer-auth-test and integration-preview (prisma/database-environment-guard.ts); DEV direct connection open (AR-OUT-2.4-1) |
| ROAD-FOUND-04 | Extend the Store data model safely | IMPLEMENTED | OUT-1 3124251, migration 20261216195035 (feature/outlet-foundation, integration Preview DB); not in Production |
| ROAD-FOUND-05 | Implement Store lifecycle and status controls | PLANNED | Partial baseline: Store.status/kind fields (OUT-1); not enforced in src/lib/tenant.ts |
| ROAD-FOUND-06 | Strengthen Better Auth authorization | PLANNED | Partial baseline: Better Auth sessions; admin and /platform use getStoreAdminAccess / requirePlatformRole; legacy StaffUser and unused admin-auth.ts (TECH-15) |
| ROAD-FOUND-07 | Implement a centralized permission catalog | PLANNED | Partial baseline: role→permission map src/lib/store-role-policy.ts; no MembershipPermission (TECH-16) |
| ROAD-FOUND-08 | Implement employee management | PLANNED | - |
| ROAD-FOUND-09 | Implement employee invitations | PLANNED | - |
| ROAD-FOUND-10 | Manage stores and warehouse locations | PLANNED | Partial baseline: Location with sellsOnline; no code, status, address or management UI |
| ROAD-FOUND-11 | Assign employees to authorized locations | PLANNED | - |
| ROAD-FOUND-12 | Enforce server-side tenant isolation | PLANNED | Partial baseline: storeId scoping, composite Seller FK; status not enforced; two-store evidence pending (TECH-20) |
| ROAD-FOUND-13 | Implement critical operation audit history | IN_PROGRESS | OUT-2 6f50d13, migration 20261217084517; OUT-2.4 paused, not accepted; AR-OUT-2.4-1 PROPOSED |
| ROAD-FOUND-14 | Implement the basic Platform Control Center | PLANNED | Partial baseline: internal /platform list behind requirePlatformRole; no activate/pause |
| ROAD-FOUND-15 | Establish automated CI quality checks | PLANNED | Gap: no CI workflow in the repository |
| ROAD-FOUND-16 | Implement real PostgreSQL integration tests | PLANNED | Partial baseline: database and integration tests for orders, auth throttle, sign-out, audit log, store status |
| ROAD-FOUND-17 | Verify security and existing application regressions | PLANNED | Partial baseline: release regressions 2026-12-16…19 (§20–22, AUTH 3.8); not a V0.1 acceptance |
| ROAD-FOUND-18 | Accept V0.1 in Vercel Preview | PLANNED | - |

### V0.2 Digital Store

Tasks: 22.

| Task ID | Original roadmap task | Status | Evidence |
|---|---|---|---|
| ROAD-DIGITAL-01 | Audit the existing product data model | IMPLEMENTED | Read-only audit 2026-12-14 (§19) and G0 review 2026-12-19 (§23) |
| ROAD-DIGITAL-02 | Extend Product and ProductVariant safely | PLANNED | - |
| ROAD-DIGITAL-03 | Implement categories brands and collections | PLANNED | Partial baseline: Category, Brand, Collection per Store with pages |
| ROAD-DIGITAL-04 | Enforce unique SKU within each Store | PLANNED | Gap: no unique (storeId, sku) (TECH-11) |
| ROAD-DIGITAL-05 | Implement product identifiers | PLANNED | - |
| ROAD-DIGITAL-06 | Implement product creation and editing | PLANNED | Partial baseline: admin product edit |
| ROAD-DIGITAL-07 | Manage size and color variants | PLANNED | Partial baseline: ProductVariant option JSON |
| ROAD-DIGITAL-08 | Localize product characteristics | PLANNED | Partial baseline: localized title and description |
| ROAD-DIGITAL-09 | Implement secure product media uploads and storage | PLANNED | - |
| ROAD-DIGITAL-10 | Optimize product images | PLANNED | - |
| ROAD-DIGITAL-11 | Implement prices and price history | PLANNED | Partial baseline: price and compareAtPrice; no PriceHistory |
| ROAD-DIGITAL-12 | Validate comparative prices and discounts | PLANNED | Partial baseline: compareAtPriceType / compareAtPriceSince; no PriceEvidence |
| ROAD-DIGITAL-13 | Implement search filters and pagination | PLANNED | Partial baseline: in-store filters and pagination; TECH-01…06 |
| ROAD-DIGITAL-14 | Implement Excel and CSV import | PLANNED | - |
| ROAD-DIGITAL-15 | Implement import preview and validation | PLANNED | - |
| ROAD-DIGITAL-16 | Prevent duplicate and repeated import operations | PLANNED | - |
| ROAD-DIGITAL-17 | Implement assortment export | PLANNED | - |
| ROAD-DIGITAL-18 | Generate and print product labels | PLANNED | - |
| ROAD-DIGITAL-19 | Manage product publication readiness | PLANNED | - |
| ROAD-DIGITAL-20 | Adapt product management for mobile devices | PLANNED | - |
| ROAD-DIGITAL-21 | Test security and product business rules | PLANNED | - |
| ROAD-DIGITAL-22 | Accept V0.2 in Vercel Preview | PLANNED | - |

### V0.3 Retail Engine

Tasks: 27.

| Task ID | Original roadmap task | Status | Evidence |
|---|---|---|---|
| ROAD-RETAIL-01 | Audit the existing inventory service | IMPLEMENTED | Read-only audit 2026-12-14 (§19) and G0 review 2026-12-19 (§23) |
| ROAD-RETAIL-02 | Extend InventoryLevel | PLANNED | - |
| ROAD-RETAIL-03 | Implement database integrity constraints | PLANNED | - |
| ROAD-RETAIL-04 | Implement InventoryMovement ledger | PLANNED | - |
| ROAD-RETAIL-05 | Implement a unified inventory operation service | PLANNED | - |
| ROAD-RETAIL-06 | Enforce inventory operation idempotency | PLANNED | - |
| ROAD-RETAIL-07 | Implement stock receipts | PLANNED | - |
| ROAD-RETAIL-08 | Initialize stock through controlled operations | PLANNED | - |
| ROAD-RETAIL-09 | Manage inventory by authorized location | PLANNED | Gap: absolute stock writes in admin (TECH-18) |
| ROAD-RETAIL-10 | Implement standalone StockReservation | PLANNED | - |
| ROAD-RETAIL-11 | Implement ReservationAllocation | PLANNED | - |
| ROAD-RETAIL-12 | Implement temporary reservation expiration | PLANNED | Gap: expiry only through Stripe checkout.session.expired; no recovery job |
| ROAD-RETAIL-13 | Implement automatic expired reservation recovery | PLANNED | - |
| ROAD-RETAIL-14 | Confirm committed inventory obligations | PLANNED | - |
| ROAD-RETAIL-15 | Release reservations to original locations | IMPLEMENTED | releaseStock by stockAllocation (src/lib/inventory.ts); test "restores the exact original locations" (src/lib/orders.integration.test.ts); not run in this review |
| ROAD-RETAIL-16 | Deduct physical inventory on handover | PLANNED | - |
| ROAD-RETAIL-17 | Receive and inspect returned products | PLANNED | - |
| ROAD-RETAIL-18 | Implement controlled inventory corrections | PLANNED | - |
| ROAD-RETAIL-19 | Reconcile balances with the inventory ledger | PLANNED | - |
| ROAD-RETAIL-20 | Implement Native POS interface | PLANNED | - |
| ROAD-RETAIL-21 | Search products by SKU and barcode | PLANNED | - |
| ROAD-RETAIL-22 | Complete POS sales safely | PLANNED | - |
| ROAD-RETAIL-23 | Implement POS operation history | PLANNED | - |
| ROAD-RETAIL-24 | Implement PostgreSQL integration tests | PLANNED | - |
| ROAD-RETAIL-25 | Test concurrent sales | PLANNED | Partial baseline: concurrent online checkout tests; no POS |
| ROAD-RETAIL-26 | Test recovery after operational failures | PLANNED | - |
| ROAD-RETAIL-27 | Accept V0.3 in Vercel Preview | PLANNED | - |

### V0.4 Storefront and Marketplace

Tasks: 29.

| Task ID | Original roadmap task | Status | Evidence |
|---|---|---|---|
| ROAD-COMMERCE-01 | Audit the existing Storefront | IMPLEMENTED | Audit 2026-12-14 (§19); OUT-UI-01 audit D-1…D-12 |
| ROAD-COMMERCE-02 | Audit the existing Outlet | IMPLEMENTED | Audit 2026-12-14 (§19); G0 review 2026-12-19 (§23) |
| ROAD-COMMERCE-03 | Implement a universal storefront template | PLANNED | Partial baseline: shared storefront /s/[site]/[locale] |
| ROAD-COMMERCE-04 | Implement individual Store branding | PLANNED | Partial baseline: Store banner, announcement, icon fields |
| ROAD-COMMERCE-05 | Configure storefront addresses and domains | PLANNED | Partial baseline: host→Store routing (src/proxy.ts); no ownership verification |
| ROAD-COMMERCE-06 | Manage publication channels | PLANNED | - |
| ROAD-COMMERCE-07 | Validate publication permissions | PLANNED | - |
| ROAD-COMMERCE-08 | Implement the shared Outlet Marketplace catalog | PLANNED | Gap: Outlet directory is a design preview |
| ROAD-COMMERCE-09 | Implement the directory of participating stores | PLANNED | Gap: Outlet directory is a design preview |
| ROAD-COMMERCE-10 | Implement individual Store pages | PLANNED | Partial baseline: store pages /s/[site] |
| ROAD-COMMERCE-11 | Implement categories and collections | PLANNED | Partial baseline: category and collection pages |
| ROAD-COMMERCE-12 | Implement server-side product search | PLANNED | Partial baseline: store-scoped search (TECH-01, TECH-07) |
| ROAD-COMMERCE-13 | Implement combined catalog filters | PLANNED | Partial baseline: in-store filters (TECH-03, TECH-06) |
| ROAD-COMMERCE-14 | Implement server-side sorting and pagination | PLANNED | Partial baseline: in-store sort and pagination (TECH-02, TECH-05) |
| ROAD-COMMERCE-15 | Optimize CatalogProjection | PLANNED | - |
| ROAD-COMMERCE-16 | Implement product cards | PLANNED | Partial baseline: product cards |
| ROAD-COMMERCE-17 | Implement product image galleries | PLANNED | Partial baseline: product image gallery |
| ROAD-COMMERCE-18 | Select available size and color combinations | PLANNED | Partial baseline: size and colour selection |
| ROAD-COMMERCE-19 | Display verified discounts | PLANNED | Partial baseline: compare-at type rules; no PriceEvidence |
| ROAD-COMMERCE-20 | Synchronize displayed product availability | PLANNED | Partial baseline: onlineStock from sellsOnline locations; no freshness (OPEN-009) |
| ROAD-COMMERCE-21 | Implement wishlist | IMPLEMENTED | Shared wishlist f2e700d; published 344397c (dpl_3VnyRX4iEWTkdJ5LHAm5UN4VvNsd); e2e/customer-platform.e2e.ts |
| ROAD-COMMERCE-22 | Implement Store-isolated cart | PLANNED | Partial baseline: per-store cart (src/lib/cart.ts); platform entry ADR-INDEX-023 PLANNED |
| ROAD-COMMERCE-23 | Prepare customer account interfaces | IMPLEMENTED | Account AUTH 3.8 + OUT-UI-01; published 344397c; acceptance BLOCKED by six AUTH items (AUTH 3.8 section) |
| ROAD-COMMERCE-24 | Implement SEO and Open Graph | PLANNED | Partial baseline: Open Graph and hreflang |
| ROAD-COMMERCE-25 | Support four languages | IMPLEMENTED | DE/FR/IT/EN; 7 widths × 4 languages (e2e/customer-platform.e2e.ts); published 344397c |
| ROAD-COMMERCE-26 | Verify responsive design and accessibility | PLANNED | Partial baseline: customer pages 7 widths × 4 languages; business UI not covered |
| ROAD-COMMERCE-27 | Test catalog performance | PLANNED | - |
| ROAD-COMMERCE-28 | Verify security and existing regressions | PLANNED | - |
| ROAD-COMMERCE-29 | Accept commerce interfaces in Vercel Preview | PLANNED | - |

### V0.4 Orders and Payments

Tasks: 35.

| Task ID | Original roadmap task | Status | Evidence |
|---|---|---|---|
| ROAD-ORDER-01 | Audit existing order and payment services | IMPLEMENTED | G0 review 2026-12-19 (§23) |
| ROAD-ORDER-02 | Extend the Order model safely | PLANNED | - |
| ROAD-ORDER-03 | Preserve immutable product price and tax snapshots | PLANNED | Partial baseline: OrderItem title/sku/option/unitPrice; no tax per line |
| ROAD-ORDER-04 | Implement independent commercial state machines | PLANNED | - |
| ROAD-ORDER-05 | Implement order status history | PLANNED | - |
| ROAD-ORDER-06 | Implement secure order creation | PLANNED | Partial baseline: createPendingOrder with reservation in one transaction |
| ROAD-ORDER-07 | Prevent duplicate order creation | IMPLEMENTED | @@unique(storeId, checkoutKey), fingerprint; test "deduplicates concurrent identical checkouts"; not run in this review |
| ROAD-ORDER-08 | Integrate with Inventory Engine | PLANNED | Partial baseline: reserveStock / releaseStock; no StockReservation |
| ROAD-ORDER-09 | Implement guest checkout | PLANNED | Partial baseline: checkout without account; order access token |
| ROAD-ORDER-10 | Implement customer identity | PLANNED | Partial baseline: Better Auth User and CustomerProfile; Customer per Store not linked |
| ROAD-ORDER-11 | Secure customer order history access | PLANNED | Partial baseline: order access token cookie (src/lib/order-access.ts) |
| ROAD-ORDER-12 | Configure shipping zones | PLANNED | - |
| ROAD-ORDER-13 | Calculate shipping rates on the server | PLANNED | Partial baseline: flat shipping per Store; no zones |
| ROAD-ORDER-14 | Validate final order totals | PLANNED | Partial baseline: server totals; amount check in webhook |
| ROAD-ORDER-15 | Implement Payment and PaymentAttempt | PLANNED | - |
| ROAD-ORDER-16 | Create payment sessions safely | PLANNED | Partial baseline: Stripe Checkout session (src/lib/payments.ts); single platform account |
| ROAD-ORDER-17 | Verify Stripe webhook authenticity | IMPLEMENTED | constructEvent on raw body, amount/currency/store/reference checks (src/app/api/stripe/webhook/route.ts) |
| ROAD-ORDER-18 | Implement a durable payment event ledger | PLANNED | Gap: no durable payment event ledger |
| ROAD-ORDER-19 | Prevent duplicate payment event processing | PLANNED | Partial baseline: status-guarded transitions; no event ledger |
| ROAD-ORDER-20 | Separate Test and Live payment environments | PLANNED | Partial baseline: no Stripe key in Production; local test mode |
| ROAD-ORDER-21 | Handle failed and late payments | PLANNED | Partial baseline: expired/failed sessions cancel; late completion not surfaced |
| ROAD-ORDER-22 | Recover interrupted checkout | PLANNED | Partial baseline: checkout draft and cancel route |
| ROAD-ORDER-23 | Implement safe order cancellation | PLANNED | Partial baseline: cancelOrderSafely for PENDING orders; tests present |
| ROAD-ORDER-24 | Implement order picking | PLANNED | - |
| ROAD-ORDER-25 | Confirm physical product handover | PLANNED | - |
| ROAD-ORDER-26 | Implement fulfillment history | PLANNED | - |
| ROAD-ORDER-27 | Manage physical product returns | PLANNED | - |
| ROAD-ORDER-28 | Implement full monetary refunds | PLANNED | - |
| ROAD-ORDER-29 | Implement partial monetary refunds | PLANNED | - |
| ROAD-ORDER-30 | Enforce refund amount limits | PLANNED | - |
| ROAD-ORDER-31 | Implement financial reconciliation | PLANNED | - |
| ROAD-ORDER-32 | Implement purchase confirmation and employee tasks | PLANNED | - |
| ROAD-ORDER-33 | Execute integration and concurrency tests | PLANNED | - |
| ROAD-ORDER-34 | Verify security and existing regressions | PLANNED | - |
| ROAD-ORDER-35 | Complete V0.4 acceptance in Vercel Preview | PLANNED | - |

### V0.5 Business and Mobile

Tasks: 34.

| Task ID | Original roadmap task | Status | Evidence |
|---|---|---|---|
| ROAD-BUSINESS-01 | Audit the existing administrative interface | IMPLEMENTED | G0 review 2026-12-19 (§23): admin uses memberships and store-role-policy; Basic Auth module unused |
| ROAD-BUSINESS-02 | Implement a unified Business Center design | PLANNED | - |
| ROAD-BUSINESS-03 | Implement responsive workspace navigation | PLANNED | - |
| ROAD-BUSINESS-04 | Implement Overview dashboard | PLANNED | - |
| ROAD-BUSINESS-05 | Implement reporting period selection | PLANNED | - |
| ROAD-BUSINESS-06 | Implement basic sales indicators | PLANNED | - |
| ROAD-BUSINESS-07 | Implement actionable operational tasks | PLANNED | - |
| ROAD-BUSINESS-08 | Integrate Products workspace | PLANNED | Partial baseline: admin products list and edit |
| ROAD-BUSINESS-09 | Integrate Inventory workspace | PLANNED | Gap: absolute stock writes (TECH-18) |
| ROAD-BUSINESS-10 | Integrate Native POS | PLANNED | - |
| ROAD-BUSINESS-11 | Integrate order management | PLANNED | Partial baseline: admin orders with permission-based transitions |
| ROAD-BUSINESS-12 | Implement customers and purchase history | PLANNED | - |
| ROAD-BUSINESS-13 | Integrate return management | PLANNED | - |
| ROAD-BUSINESS-14 | Integrate financial control | PLANNED | - |
| ROAD-BUSINESS-15 | Implement basic sales channel analytics | PLANNED | - |
| ROAD-BUSINESS-16 | Integrate employee management | PLANNED | - |
| ROAD-BUSINESS-17 | Implement Storefront settings | PLANNED | - |
| ROAD-BUSINESS-18 | Implement Store settings | PLANNED | - |
| ROAD-BUSINESS-19 | Display critical integration health | PLANNED | - |
| ROAD-BUSINESS-20 | Implement mobile navigation | PLANNED | - |
| ROAD-BUSINESS-21 | Implement mobile quick actions | PLANNED | - |
| ROAD-BUSINESS-22 | Implement mobile product management | PLANNED | - |
| ROAD-BUSINESS-23 | Implement mobile inventory operations | PLANNED | - |
| ROAD-BUSINESS-24 | Implement mobile POS | PLANNED | - |
| ROAD-BUSINESS-25 | Implement mobile order picking | PLANNED | - |
| ROAD-BUSINESS-26 | Adapt interfaces to authorized permissions | PLANNED | - |
| ROAD-BUSINESS-27 | Localize the workspace in four languages | PLANNED | - |
| ROAD-BUSINESS-28 | Verify responsive design and accessibility | PLANNED | - |
| ROAD-BUSINESS-29 | Monitor critical operations | PLANNED | - |
| ROAD-BUSINESS-30 | Verify backup and recovery | PLANNED | - |
| ROAD-BUSINESS-31 | Execute comprehensive application tests | PLANNED | - |
| ROAD-BUSINESS-32 | Execute Easy Shopping Test | PLANNED | - |
| ROAD-BUSINESS-33 | Verify all applicable P0 requirements | PLANNED | - |
| ROAD-BUSINESS-34 | Complete Demo Ready acceptance | PLANNED | - |

### V1.0 Commercial Ready

Tasks: 30.

| Task ID | Original roadmap task | Status | Evidence |
|---|---|---|---|
| ROAD-PILOT-01 | Confirm Demo Ready acceptance | PLANNED | - |
| ROAD-PILOT-02 | Select the first commercial partner | PLANNED | - |
| ROAD-PILOT-03 | Audit existing Store operations | PLANNED | - |
| ROAD-PILOT-04 | Agree the commercial business model | PLANNED | - |
| ROAD-PILOT-05 | Complete legal review | PLANNED | - |
| ROAD-PILOT-06 | Verify tax and accounting requirements | PLANNED | - |
| ROAD-PILOT-07 | Verify the payment business model | PLANNED | - |
| ROAD-PILOT-08 | Complete independent critical security review | PLANNED | - |
| ROAD-PILOT-09 | Prepare Production infrastructure | PLANNED | - |
| ROAD-PILOT-10 | Verify backup and recovery | PLANNED | - |
| ROAD-PILOT-11 | Register the first real Store | PLANNED | - |
| ROAD-PILOT-12 | Configure employees and permissions | PLANNED | - |
| ROAD-PILOT-13 | Configure the physical retail location | PLANNED | - |
| ROAD-PILOT-14 | Configure Store branding | PLANNED | - |
| ROAD-PILOT-15 | Connect the Store domain | PLANNED | - |
| ROAD-PILOT-16 | Prepare the product assortment | PLANNED | - |
| ROAD-PILOT-17 | Import products and photographs | PLANNED | - |
| ROAD-PILOT-18 | Verify prices and discounts | PLANNED | - |
| ROAD-PILOT-19 | Reconcile physical inventory | PLANNED | - |
| ROAD-PILOT-20 | Configure Native POS | PLANNED | - |
| ROAD-PILOT-21 | Configure commercial payments | PLANNED | - |
| ROAD-PILOT-22 | Configure delivery and return policies | PLANNED | - |
| ROAD-PILOT-23 | Train employees | PLANNED | - |
| ROAD-PILOT-24 | Execute controlled sales scenarios | PLANNED | - |
| ROAD-PILOT-25 | Verify all mandatory LAUNCH requirements | PLANNED | - |
| ROAD-PILOT-26 | Obtain explicit owner launch approval | PLANNED | - |
| ROAD-PILOT-27 | Launch commercial operations | PLANNED | - |
| ROAD-PILOT-28 | Execute Production Smoke Test | PLANNED | - |
| ROAD-PILOT-29 | Monitor and support the first 30 days | PLANNED | - |
| ROAD-PILOT-30 | Prepare the final pilot Store report | PLANNED | - |

### V2.0 Partner Ready

Tasks: 24.

| Task ID | Original roadmap task | Status | Evidence |
|---|---|---|---|
| ROAD-PARTNER-ROAD-01 | Analyze the first commercial pilot | PLANNED | - |
| ROAD-PARTNER-ROAD-02 | Standardize partner onboarding | PLANNED | - |
| ROAD-PARTNER-ROAD-03 | Implement automated partner registration | PLANNED | - |
| ROAD-PARTNER-ROAD-04 | Automate Store and workspace provisioning | PLANNED | - |
| ROAD-PARTNER-ROAD-05 | Implement a storefront setup wizard | PLANNED | - |
| ROAD-PARTNER-ROAD-06 | Enable independent assortment import | PLANNED | - |
| ROAD-PARTNER-ROAD-07 | Automate readiness checks | PLANNED | - |
| ROAD-PARTNER-ROAD-08 | Implement independent seller payment accounts | PLANNED | - |
| ROAD-PARTNER-ROAD-09 | Implement platform subscriptions and billing | PLANNED | - |
| ROAD-PARTNER-ROAD-10 | Implement Marketplace commission accounting | PLANNED | - |
| ROAD-PARTNER-ROAD-11 | Expand Platform Control Center | PLANNED | - |
| ROAD-PARTNER-ROAD-12 | Expand integration health monitoring | PLANNED | - |
| ROAD-PARTNER-ROAD-13 | Integrate existing external POS systems | PLANNED | - |
| ROAD-PARTNER-ROAD-14 | Enable camera and external scanner workflows | PLANNED | - |
| ROAD-PARTNER-ROAD-15 | Implement PWA and mobile stocktaking | PLANNED | - |
| ROAD-PARTNER-ROAD-16 | Expand notification capabilities | PLANNED | - |
| ROAD-PARTNER-ROAD-17 | Implement international delivery | PLANNED | - |
| ROAD-PARTNER-ROAD-18 | Expand business analytics | PLANNED | - |
| ROAD-PARTNER-ROAD-19 | Monitor infrastructure expenditure | PLANNED | - |
| ROAD-PARTNER-ROAD-20 | Execute load tests with 100000 SKU | PLANNED | - |
| ROAD-PARTNER-ROAD-21 | Connect the controlled partner group | PLANNED | - |
| ROAD-PARTNER-ROAD-22 | Verify all sixteen PARTNER requirements | PLANNED | - |
| ROAD-PARTNER-ROAD-23 | Prepare scalable partner support operations | PLANNED | - |
| ROAD-PARTNER-ROAD-24 | Complete Partner Ready acceptance | PLANNED | - |

## 04. Task dependencies

- Foundation precedes Digital Store.
- Digital Store precedes Retail Engine.
- Retail Engine precedes commerce acceptance.
- Storefront and Marketplace precede full order acceptance.
- Orders and payments precede Demo Ready acceptance.
- Demo Ready precedes commercial activation.
- Commercial pilot precedes controlled partner expansion.
- Exact task dependencies must be recorded before implementation.
- Package-level development and acceptance dependencies: 07-roadmap.md §28.2 (2026-12-19).
- Sequence alone does not prove a technical dependency.
- Independent seller payments must precede the second commercial seller.
  Amended 2026-12-19 by ADR-INDEX-025: before the first real online sale of an independent seller.
- Mandatory dependencies may require earlier implementation.
- Do not bypass an unresolved mandatory dependency.

## 05. Task status definitions

| Status | Meaning |
|---|---|
| PLANNED | Not yet verified or started in this register |
| IN_PROGRESS | Active authorized implementation or audit |
| BLOCKED | Cannot proceed until a recorded blocker is resolved |
| IMPLEMENTED | Implementation complete; acceptance pending |
| VERIFIED | Applicable checks passed and acceptance recorded |
| DEFERRED | Explicitly approved postponement |

A task is complete only when VERIFIED.
Reopen a verified task if a regression invalidates its evidence.
Record status transitions and reasons.
Keep the status summary synchronized with the task register.

## 06. Requirement traceability

Preserve original ADR, BR, UX, QA, security, integration and ROAD identifiers.
Before each task, record applicable requirements and dependencies.
Use the original documents as authoritative requirement sources.
Do not invent requirement mappings or mark them complete without review.

Task record template:

- Task ID:
- Version:
- Objective:
- Applicable requirements:
- Mandatory dependencies:
- Acceptance criteria:
- Authorized scope:
- Existing implementation findings:
- Changed files:
- Status:
- Evidence:
- Reviewer and acceptance:
- Remaining work:

## 07. Test evidence

Record actual commands, environment, commit and results.

| Check | Initial status |
|---|---|
| Prisma Validate | NOT RUN |
| Prisma Generate | NOT RUN |
| TypeScript | NOT RUN |
| ESLint | NOT RUN |
| Vitest | NOT RUN |
| PostgreSQL integration | NOT RUN |
| Production build | NOT RUN |
| Playwright | NOT RUN |
| Accessibility | NOT RUN |
| Performance | NOT RUN |
| Security | NOT RUN |
| Preview | NOT RUN |
| Production smoke | NOT RUN |

Use PASS, FAIL, NOT RUN or justified NOT APPLICABLE.
Never reuse historical test results as current evidence.
Never report tests that were not executed.

## 08. Acceptance and quality gates

- Apply 06-quality-standards.md.
- Preserve all mandatory business and security requirements.
- Record evidence for every applicable acceptance condition.
- Verify tenant isolation and critical transaction integrity.
- Verify applicable regression tests.
- Do not mark a task VERIFIED with unresolved blocking failures.
- Apply all applicable RELEASE, LAUNCH and PARTNER requirements.
- Obtain explicit authorization before Production changes.

## 09. Change journal

| Date | Task | Change | Evidence |
|---|---|---|---|
| 2026-12-11 | Documentation | Initial planning register | Creation audit pending |

Record subsequent implementation changes here.

## 10. Blockers and discovered issues

| ID | Task | Issue | Severity | Status | Resolution |
|---|---|---|---|---|---|
| G0-01 | ROAD-FOUND-05, 12 | Store.status/kind not enforced in routing, APIs and actions | Critical before any real Store | OPEN | Package A |
| G0-02 | ROAD-PILOT-05…07; ADR-INDEX-025 | One platform Stripe account; no independent seller payments; tax review (Art. 20a VATA) pending | Critical before first independent online sale | OPEN | Package G; specialist |
| G0-03 | ADR-INDEX-024; §12.3 of 02 | Public demo mode on the main domain must be separated before the first real Store | Critical before pilot | OPEN | Package A (before F2) |
| G0-04 | ROAD-FOUND-13 | Migrations 16/17 not in Production; release path needs AR-OUT-2.4-1 decision | High | OPEN | OUT-2.4 |
| G0-05 | ROAD-RETAIL-12, 13 | Reservation expiry depends only on the Stripe webhook; no recovery job | High | OPEN | Package E |
| G0-06 | ROAD-ORDER-18, 21 | No durable payment event ledger; late completion of a cancelled order is not surfaced | High | OPEN | Package G |
| G0-07 | ROAD-RETAIL-09; TECH-18 | Admin writes absolute stock values over reservations | High | OPEN | Package E |
| G0-08 | ROAD-DIGITAL-04; TECH-11 | No unique SKU per Store | High | OPEN | Package D |
| G0-09 | ROAD-COMMERCE-05 | Custom domains routed without ownership verification | High before custom domains | OPEN | Package B |
| G0-10 | OPS register | No error monitoring or alerting found in the repository | High before pilot | OPEN | Package A / F1 (BUSINESS-29) |

Existing documented risks remain open until verified.
No new implementation blockers have been audited in this register.
Open architecture questions remain in 08-decisions.md.

## 11. Technical debt

| ID | Task | Description | Risk | Planned resolution | Status |
|---|---|---|---|---|---|
| TD-01 | ROAD-FOUND-06 | Unused Basic Auth module src/lib/admin-auth.ts and legacy StaffUser model (TECH-15) | Confusion, accidental reuse | Remove after FOUND-06 review | OPEN |
| TD-02 | ROAD-FOUND-15 | No CI workflow | Regressions found late | FOUND-15 | OPEN |

Do not create temporary security or financial bypasses.
Record existing debt discovered during the repository audit.

## 12. Migration control

- No migration authorized by this document.
- Identify target database environment before any database operation.
- Preserve existing records and commercial product lines.
- Follow Expand, Migrate, Validate, Switch and Contract.
- Require isolated validation and a recovery plan.
- Obtain explicit Production migration authorization.

| Migration | Environment | Authorization | Validation | Status |
|---|---|---|---|---|
| 20261216195035_store_status_kind | DEV, customer-auth-test, integration-preview | OUT-1 | Database tests | Applied there; not Production |
| 20261217084517_audit_log | DEV, customer-auth-test, integration-preview | OUT-2.4 (not accepted) | Database tests | Applied there; not Production; AR-OUT-2.4-1 open |

## 13. Vercel release control

- Preview and Production are separate environments.
- Apply the approved release gates.
- No Production deployment authorized by this document.
- Record deployment identifier, commit, environment and evidence.
- Application rollback does not automatically restore database state.

| Version | Commit | Environment | Deployment | Result |
|---|---|---|---|---|

## 14. Completed documentation stages

| Stage | Document | State |
|---|---|---|
| 1 | README.md | Structurally verified |
| 2 | 01-architecture.md | Structurally verified |
| 3 | 02-business-rules.md | Structurally verified |
| 4 | 03-data-model.md | Structurally verified |
| 5 | 04-user-experience.md | Structurally verified |
| 6 | 05-integrations.md | Structurally verified |
| 7 | 06-quality-standards.md | Structurally verified |
| 8 | 07-roadmap.md | Structurally verified |
| 9 | 08-decisions.md | Structurally verified |
| 10 | 09-progress.md | Final audit pending |
| 11 | 01–11, README (architecture v1.0 supplements) | Drafted 2026-12-19; joint review pending; not committed |

Full semantic reconciliation and task coverage review remain pending.
Documentation is not implementation evidence.

## 15. Handover and working protocol

- Read AGENTS.md and all ten Outlet documents.
- Read installed Next.js documentation before relevant coding.
- Verify current branch, HEAD and working tree.
- Resume from the recorded active task.
- Work through the terminal one step at a time.
- Inspect existing implementation before editing.
- Reuse existing functionality where appropriate.
- Preserve all approved architecture and safety boundaries.
- Record requirements, dependencies and acceptance evidence.
- Report stage, completed work, checks, issues, next step and remaining work.
- Do not expose credentials or access unnecessary secrets.
- Do not push, deploy or migrate without separate authorization.

Next action: final documentation audit.
Next implementation task after acceptance: ROAD-FOUND-01.

## 16. Supplemental storefront refinement

Date: 2026-12-12.

Existing storefront product detail, cart, responsive
layout and navigation refinement is recorded in:

`../storefront-refinement-2026-12.md`

This is supplemental maintenance and refinement,
not completion of an Outlet roadmap implementation task.

Digital Studio remains PLANNED.

The 219-task roadmap, existing task statuses,
release gates and priorities remain unchanged.

Next Outlet implementation task: ROAD-FOUND-01.


## 17. Checkout refinement evidence

Date: 2026-12-13.

Branch: refinement/checkout-experience.
Base commit: 3b53586.

Detailed implementation and acceptance evidence:

`../storefront-refinement-2026-12.md` section 11.

Recorded local results:

- TypeScript: PASS.
- Full ESLint: PASS.
- Vitest: 1232/1232 PASS.
- Isolated PostgreSQL integration: 16/16 PASS.
- Checkout browser regression: 102/102 PASS.
- Local next build: PASS.
- Git diff check: PASS.

Total successful test executions: 1350.

Relevant implementation evidence must be mapped to
applicable ROAD-FOUND, ROAD-RETAIL, ROAD-COMMERCE
and ROAD-ORDER requirements during the repository audit.

No roadmap task status is changed by this supplemental
report. All 219 task identifiers remain unchanged.

Verified roadmap completion remains 0 of 219 tasks
until formal requirement mapping and acceptance.

Commercial payment acceptance, administrative stock
concurrency and other recorded technical risks remain open.

Digital Studio remains PLANNED.

The independently deployable single-store product is
a proposed additional deployment model requiring
architecture review. Existing ADR decisions remain binding.

Next Outlet implementation task: ROAD-FOUND-01,
after completion of the current storefront refinement.

No Production changes are authorized.

## 18. Responsive storefront experience refinement

Date: 2026-12-13.

Branch: refinement/storefront-experience-v2.
Base commit: 6e7edb4.

Detailed implementation and acceptance evidence:

`../storefront-refinement-2026-12.md` section 12.

Recorded results:

- Mobile hero and responsive spacing refined.
- New optimized mobile WebP banner added.
- Tablet and desktop composition refined.
- TypeScript: PASS.
- Full ESLint: PASS.
- Unit tests: 1232 PASS, 16 integration tests skipped.
- Production build: PASS.
- Git diff check: PASS.

Visual limitations and remaining verification
requirements are recorded in section 12.

Git and Vercel publication remain pending.

No Outlet roadmap task status is changed.
All 219 task identifiers remain unchanged.
Verified roadmap completion remains 0 of 219 tasks.

Digital Studio remains PLANNED.

Next Outlet implementation task: ROAD-FOUND-01,
after storefront refinement acceptance.

## 19. Foundation architecture audit and branch preparation

Date: 2026-12-14.

Repository baseline: 1c44335.
Development branch: feature/outlet-foundation.

### Architecture evidence

The repository review covered:

- Existing storefront and platform routing.
- Product, variant and inventory models.
- Store, seller and location boundaries.
- Catalog search, filters and pagination.
- Database relationships and migration constraints.
- Authentication and authorization.
- Administrative inventory operations.
- Existing documentation and roadmap dependencies.

Public competitive feature research was recorded.

The approved customer navigation is:

- Stores: default Outlet destination.
- Categories: cross-store product discovery.
- Special Offers: verified special benefits.

Brands remain accessible through search and filters.
All Products remains accessible through Categories.

See `10-discovery-architecture.md`.

### Audit limitations

Twenty technical findings and verification gaps
remain open.

Twenty supplemental discovery requirements
are recorded for subsequent roadmap mapping.

The audit does not establish that every finding
is a reproduced defect.

The audit does not establish full implementation
coverage, security acceptance or commercial readiness.

No new application tests were executed as part
of this documentation-only step.

The technical specification, detailed URL policy,
Special Offers eligibility and other open decisions
require subsequent implementation review.

Existing ADR decisions and P0/P1/P2 priorities
remain binding.

### Previous storefront release clarification

The pending publication statements in section 18
describe the historical state on 2026-12-13.

Subsequent publication and mobile acceptance
are recorded in:

`../storefront-refinement-2026-12.md`

The repository baseline includes the later
mobile acceptance documentation.

This clarification does not imply full responsive
or commercial acceptance.

### Roadmap status

- ROAD-FOUND-01: VERIFIED — architecture audit recorded.
- ROAD-FOUND-02: VERIFIED — development branch created.
- ROAD-FOUND-03: PLANNED — next task.

The audit task is accepted as a completed
repository review, not as verification of all
application requirements.

All original 219 task identifiers remain unchanged.

Verified tasks: 2.
Remaining tasks: 217.

No application code, database schema, database data,
Production configuration or deployment is changed
by this documentation step.

No commit or push is authorized by this record.

End of implementation progress register.

## 20. Production release — 2026-12-16

Status: PUBLISHED AND VERIFIED.

### Release identity

- Product: THE STORES.
- Environment: Vercel Production.
- Public domain: https://thestores.vercel.app
- Release commit: ef9d60924727577836348b5338940dbec4c3e9a0.
- Release branch: main.
- Deployment ID: dpl_3irYTkhzsbA9GeBmTiBEPsrpWYcb.
- Deployment status: Ready.
- Production branch tracking: main.
- Previous Production deployment:
  dpl_CjjWCwn148VfHA4EXcE6PqcSWUzF.

### Database release

Production database migrations:
15/15 completed.

Four migrations applied successfully:

- 20261214193057_customer_profile_addresses
- 20261215083147_auth_rate_limit
- 20261215100607_auth_account_throttle
- 20261215100639_auth_throttle_generation

Validation:
- No failed or rolled-back migrations.
- Production migrate status: up to date.
- Production schema diff: empty.
- Four new tables verified.
- Ten indexes verified.
- Two foreign keys verified.
- AuthThrottle CHECK constraint verified.
- Backup branch: backup-before-release-2026-12-16.

### Git release

- main advanced by fast-forward.
- main, origin/main and origin/feature/outlet-foundation
  point to ef9d609.
- No merge conflicts.
- Working tree clean at release acceptance.
- No additional release commit required.

### Production browser acceptance

Desktop and mobile acceptance:

- Browsers: Chromium and WebKit.
- Desktop widths: 1440, 1280, 1024.
- Mobile widths: 390, 375, 360.
- Seven routes checked.
- Total browser assertions: 84.
- Blocking issues: 0.
- Horizontal overflow: none.
- Hydration errors: none.
- Application HTTP 5xx errors: none.
- Broken images: none.

HTTP acceptance:
- Root redirect: PASS.
- DE, EN, FR, IT storefronts: PASS.
- Account route: PASS.
- Products, cart and wishlist: PASS.
- Empty checkout redirect: PASS.
- Auth session endpoint: PASS.

### Code quality

- TypeScript: PASS.
- ESLint: PASS.
- Unit tests: 1818 passed.
- Skipped tests: 32.
- Failed tests: 0.
- Release migration rehearsal: PASS.

### Account and commerce limitations

Production currently has no registered users.

Consequently:
- Real customer login is not yet accepted.
- Employee login and administrative access are not yet accepted.
- Account profile and authenticated order history
  require further implementation and testing.
- Payment processing and real order creation
  were not tested during this release.

No synthetic production users or orders were created.

### Release conclusion

The ef9d609 version is published on the public
Production domain and passed the recorded
Desktop and Mobile acceptance checks.

This release confirms the deployment and the
verified existing storefront functionality.

It does not mean the complete THE STORES
commercial platform or Account Center is finished.

The original 219 Outlet roadmap task identifiers
and their acceptance statuses remain unchanged.

Next development focus:
Account Center — P-1, isolated DEV test customer
and authenticated end-to-end acceptance.

Production release accepted: 2026-12-16.

## 21. Production release — 2026-12-17 (interface refinement)

### Release

- Environment: Vercel Production.
- Public domain: https://thestores.vercel.app
- Release commit: 72038e5161962264f73e25e1b8891307a7d56d26.
- Release branch: refinement/mobile-tablet-release,
  integrated into main by fast-forward (ef9d609 → 72038e5).
- Deployment ID: dpl_6pRTKdqhWnoXY4BbUooRXXG9tqsq (Ready).
- Previous Production deployment (rollback target):
  dpl_3irYTkhzsbA9GeBmTiBEPsrpWYcb (ef9d609).
- Vercel settings, Production Branch and environment
  variables were not changed.

### Published changes

- 754a837: release documentation of 2026-12-16.
- 77927cf: signed-in Account Center E2E and DEV customer
  bridge (test-only; guarded by RUN_* flags, NODE_ENV and
  the database environment guard).
- 72038e5: responsive header (promo bar, logo, cart,
  mobile search, tablet navigation and language dropdown
  that keeps path, query and scroll), 44 px touch targets,
  approved mobile Hero and product card sizes, guest Konto
  panel with signed-in, unverified and error states,
  search input that keeps text and focus through
  hydration, DEV-only registration preview with short
  consent text, tablet header E2E projects.

### Database

- No Production migration. Production remains at
  15/15 migrations; the release code uses that schema.
- No Production data was written.

### Verification

Release worktree (from 77927cf plus the interface files):
- TypeScript: PASS. ESLint: PASS. git diff --check: PASS.
- Unit tests: 1847 passed, 32 skipped (guarded database
  tests), 0 failed.
- Production build (npm run build): PASS.
- E2E (Chromium, WebKit, Firefox): 218 passed,
  100 skipped (signed-in and DEV-database suites behind
  RUN_* flags), 46 failed. 44 failures also fail on the
  unchanged baseline 77927cf (stale checkout E2E expecting
  a single name field, home "new" wording, phone account
  panel heading and focus). The other 2 (focus logo tap,
  footer header heart) passed 3/3 on targeted repetition.
- Responsive sweep: 9 viewports (360–1920 px) × 4 locales
  × 3 engines × 5 pages, no horizontal overflow; demo
  store header and bottom navigation targets ≥ 44 px.
- Production checks: home, catalog, search, cart, wishlist,
  Konto panel, login, language switching (phone panel,
  tablet dropdown) in three engines; registration form
  absent; no Production error logs after deployment.

### Known limitations

- Search without JavaScript: results are correct, but the
  header field is empty on the results page (the query is
  filled only after hydration). Proposed minimal fix:
  render the query server-side as the field's initial
  value without restoring the remount that lost input.
  Not implemented; needs owner approval.
- Partner storefront avenue (DEV only): logo link 81×20
  and search button 32×32 on phones; unchanged by this
  release. /s/avenue does not exist in Production data.
- Vercel Preview of new branches fails at prisma generate:
  Preview variables are scoped to specific branches.
- Signed-in Account Center was not checked in Production
  (no Production users; no synthetic users created).
- Stale E2E specs listed above need a separate update.

### Not published

- OUT-1 (3124251, Store status and kind): requires
  Production migration 20261216195035; kept on
  feature/outlet-foundation.
- OUT-2 AuditLog (uncommitted): OUT-2.4 not accepted
  (database tests, commit tests and acceptance pending);
  requires migration 20261217084517.
- AR-OUT-2.4-1: PROPOSED, not implemented. On 2026-12-17
  12:53 UTC advisory lock 72707369 was no longer held in
  DEV (DEV 17/17 migrations, AuditLog 0 rows, data
  unchanged).

### Continuation point

- main = origin/main = 72038e5 (Production).
- feature/outlet-foundation: 3124251 plus uncommitted
  OUT-2 work, unchanged; to be synchronized with main
  before OUT-2.4 resumes.
- Next: owner acceptance on a real phone, then OUT-2.4.

## 22. Protected demo mode on the main domain — 2026-12-17

### Release

- Commit: 69d54e40dbbcfc0de75b83ffd9904fce458cd455
  (branch refinement/demo-mode, main by fast-forward).
- Deployment: dpl_3PrwFDKCXccvRLAHDBMw4Pa7Ez3R (Ready).
- Rollback target: dpl_6pRTKdqhWnoXY4BbUooRXXG9tqsq (72038e5).
- Vercel change approved by the owner: one Production
  variable DEMO_ACCESS_CODE (Secret). Nothing else changed.

### What it does

- Entry: https://thestores.vercel.app/demo — access code
  form; the code is kept in the owner's macOS Keychain
  ("THE STORES demo access"), never in Git, docs or URLs.
- Session: HMAC-signed HttpOnly Secure SameSite=Lax cookie,
  7 days; checked on the server for every preview.
- Revocation: "Demo-Modus beenden" ends the session; a new
  DEMO_ACCESS_CODE ends all sessions; removing the variable
  turns demo mode off.
- Brute-force brake: 5 wrong codes per address and 30 per
  instance in 15 minutes; the code has about 100 bits.
- Previews in a demo session: 12 Outlet store cards,
  AVENUE storefront, registration form preview.
- AVENUE: no Store row in Production; shown read-only from
  the demo store's catalog with the AVENUE branding of the
  DEV row. The proxy passes only GET page requests;
  checkout steps, orders, admin and all writes return 404;
  getStore never serves it to a server action.
- Demo responses: X-Robots-Tag noindex, no-store; a yellow
  bar marks every demo page.
- Unchanged: public site for visitors, sign-up disabled on
  the server, payments, Production database (no writes,
  no seed, no migration).

### Verification

- TypeScript, ESLint, git diff --check: PASS.
- Unit tests: 1863 passed, 32 skipped, 0 failed
  (16 new demo tests: token, code, brake, proxy rules,
  getStore refusal in server actions).
- Production build: PASS; Outlet, /demo and store routes
  render per request.
- Local production build, server matrix: 33/35; the two
  differences are expected (the DEV database has a real
  avenue row, which wins over the demo store).
- Browser flow (local, 3 engines, phone and desktop): 57/57.
- Regression E2E: 106 passed, 2 failed (phone-navigation,
  already failing on baseline 77927cf).
- Production, 3 engines × 390/768/1440 px: 164/167; the 3
  are WebKit console messages about cancelled RSC prefetches
  that also appear for visitors without demo mode.

### Not changed

- OUT-1, OUT-2, OUT-2.4: unchanged on feature/outlet-foundation.
- AR-OUT-2.4-1: PROPOSED.
- Migrations 16 and 17 not applied to Production.

## AUTH 3.8 — Customer sign-out, local acceptance — 2026-12-18

Not numbered: sections 23+ belong to the main line; this one
lives on feature/customer-auth until it is merged.

### Scope

Branch feature/customer-auth, worktree
/Users/andrei/Desktop/the_stores_mobile_release, local only
(not pushed, not deployed). Database: customer-auth-test only.

| Stage | Commit | Content |
|---|---|---|
| 3.8a | 8b532ba | Confirmed sign-out contract, client button |
| 3.8b | 141929d | Sign-out in the Account Center, tab sync, personal data guard |
| 3.8c | 055560e | Sign-out integration tests on customer-auth-test |
| 3.8d.1 | be76a85 | Guarded local HTTPS production preview |
| 3.8d.2 | 454bfb6 | Retrying, leftover-guarded fixture cleanup |
| 3.8d.3a | 551291d | No other customer's data from restored form fields |
| 3.8d.3b | b6d5133 | Session validated before personal data is shown |
| 3.8d.4 / 4a | 983077e | Sign-out regression suite; keyboard focus kept |

Architecture: 11-account-auth-architecture.md “Stage 3.8 —
Customer sign-out”. Decisions: 08-decisions.md ADR-AUTH-001 …
005.

### Verification (Stage 3.8e, 2026-12-18)

- TypeScript, ESLint (0 errors; 1 old warning in
  demo-mode-bar.tsx), git diff --check: PASS.
- Unit: 2185 passed, 45 skipped. Targeted security tests
  (13 files): 387 passed.
- Integration (13 tests) on the HTTPS preview and on the dev
  server (test-mode guest checkout): 13/13 each.
- Browser regression, Chromium / Firefox / WebKit:
  42/42 (visual 1440 / 768 / 390 / 360 px × DE / FR / IT / EN;
  functional sign-out regression). Keyboard focus after a
  failed sign-out kept in 48/48 combinations. A stale page
  without BroadcastChannel / localStorage hidden after 28–31 s
  (maximum 45 s); checks 28–33 s apart; retry backoff 5 / 10 s.
- Production build: PASS.
- customer-auth-test before / after: 27 tables, no
  differences, 15/15 migrations, checksums unchanged, drift 0,
  leftovers 0, locks 0, other connections 0.

### Known limitations

- BLOCKED: real Safari and iPhone, real autofill, a really
  frozen tab, a real bfcache restore, a real window focus,
  cacheComponents / Activity in the application.
- Hiding is not erasing (RSC payload / Router Cache until the
  reload); the 45 s maximum is not a real-time guarantee while
  the browser is suspended; bfcache restore checks outside the
  backoff.
- The DEV-database E2E suites (port 3000) were not run from
  the AUTH worktree.

### Not changed

- Production, Vercel, environment, migrations, OUTLET,
  feature/outlet-foundation and its working folder.

### Continuation point

- Owner acceptance of Stage 3.8e.
- Then a controlled merge with OUT-UI-01 (preliminary audit
  2026-12-18: one shared file, the store layout, merges
  cleanly; the new unified Account panel on platform pages has
  no sign-in / sign-out entry yet — a decision for the merge),
  the full AUTH regression on the merged code, Vercel Preview,
  acceptance from a computer and a real iPhone.

## 23. Outlet architecture v1.0 consolidation — 2026-12-19

### Scope

Documentation only, in a separate worktree
(branch docs/outlet-architecture-v1 from 288b06c).
No application code, database, migration, ENV,
Production, push or merge. Not committed: joint review
by the owner and ChatGPT pending.

### Baseline verified read-only

- origin/main and Production: 344397c,
  dpl_3VnyRX4iEWTkdJ5LHAm5UN4VvNsd, READY.
- integration/out-ui-01-auth: 288b06c, 17 migrations.
- feature/outlet-foundation: 1bca425 local
  (origin 0592a28).
- Registers: 100 BR; 70 model specifications;
  297 quality identifiers (06-quality-standards.md §24,
  exact composition); 219 tasks; DISC-01…20;
  OPEN-001…009; ADR-INDEX-001…029.

### Decisions recorded (08-decisions.md)

| ID | Subject | Status |
|---|---|---|
| ADR-INDEX-024 | Outlet center as Location participation; pilot without Center model | ACCEPTED (concept) |
| ADR-INDEX-025 | Independent payments and tax review before first independent online sale | ACCEPTED (principle); scheme OPEN-004 |
| ADR-INDEX-026 | Digital and Connected Store on one core; one inventory authority per Location (Reserve & Collect only PROPOSED, ADR-INDEX-027) | ACCEPTED (concept) |
| ADR-INDEX-027 | Reserve & Collect as first pilot; BR-097 pickup to P0 for the pilot | PROPOSED |
| OPEN-009 | Inventory freshness policy | PROPOSED |
| ADR-INDEX-028 | One commercial core for Outlet, New, Second Story; differences as rules and extensions | ACCEPTED (concept) |
| ADR-INDEX-029 | Store and platform responsibility boundary; no obstacle to future cross-store cart, orders, payments | ACCEPTED (concept) |

### Corrections of earlier statements

- The admin and /platform use Better Auth sessions and
  memberships; the Basic Auth module is unused
  (TECH-15), not an active shared password.
- The quality register is 297, not 309 (06 §24).
- OUT-2.5 … OUT-11 are not defined in the repository;
  mapping in 07-roadmap.md §29.

### Status changes

13 tasks IMPLEMENTED (acceptance pending), 1 IN_PROGRESS
(ROAD-FOUND-13); evidence in §03. VERIFIED unchanged: 2.
Remaining to VERIFIED: 217 of 219.

### Next step

ROAD-FOUND-13 / OUT-2.4, after owner approval:
synchronize feature/outlet-foundation with main 344397c,
decide AR-OUT-2.4-1, accept the AuditLog on an isolated
database. Execution order: 07-roadmap.md §28.

### Revision after K1–K4 (owner decision 2026-12-19)

- §28 rewritten: order A → B → D → E → C → G → F1 →
  F2 → H → I → J; development and acceptance
  dependencies separated; interface work never blocked.
- ROAD-PILOT tasks accepted only after G and Demo Ready;
  ROAD-BUSINESS tasks attached to the packages whose
  services they integrate; COMMERCE-19, 20, 29 accepted
  after D and E; COMMERCE-08 moved to D.
- Verified: 219 tasks mapped once, no unknown or
  duplicate identifier, dependency graph acyclic.
- Reserve & Collect (ADR-INDEX-027) and OPEN-009 stay
  PROPOSED and outside the mandatory launch path.
- Discovery with potential partners runs in parallel
  (ROAD-PILOT-02, 03).
- ROAD-FOUND-13 / OUT-2.4 remains the first technical
  stage after architecture acceptance.

### Documentation transfer plan to main (not executed)

Only after the joint acceptance and a separate permission
for each step. The branch docs/outlet-architecture-v1 is
never merged: its base 288b06c contains nine commits and
fourteen code files that are not in main, including
migrations 20261216195035 and 20261217084517.

1. Record the accepted text: commit the twelve files in
   the_stores_docs on docs/outlet-architecture-v1 as an
   archival record (permission required).
2. Create a clean worktree from origin/main (344397c or
   the then current main) on a new branch, for example
   docs/outlet-architecture-v1-main.
3. Copy exactly docs/outlet/README.md and
   docs/outlet/01 … 11 from the_stores_docs into it.
   Between 344397c and 288b06c the documentation differs
   only in 08-decisions.md (the AR-OUT-2.4-1 entry), which
   is documentation and is carried over intentionally.
4. Checks before any commit:
   - git diff --name-only origin/main lists only
     docs/outlet files;
   - no change outside docs/outlet (empty diff for
     ':!docs/outlet');
   - register audit: 100 BR, 70 model specifications,
     297 quality identifiers, 219 tasks with one primary
     package each, acyclic dependencies, ADR and OPEN
     identifiers defined once;
   - no credentials, connection strings or personal data
     in the diff.
5. Commit documentation only; owner review of the diff.
6. Publication to main by fast-forward only with explicit
   permission, no force. A push of a new branch can start
   a Vercel Preview build that fails without branch
   variables (expected, harmless); the update of main
   redeploys Production with unchanged application code:
   verify Ready and the main pages, rollback through
   Vercel Instant Rollback if needed.
7. feature/outlet-foundation receives the documentation
   when it is synchronized with main at the start of
   ROAD-FOUND-13 / OUT-2.4.
