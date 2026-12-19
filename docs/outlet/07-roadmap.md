# THE STORES Outlet - Implementation Roadmap

Status: Approved planning baseline; implementation pending.

Scope: Outlet pilot and controlled partner expansion.

All requirements in the preceding architecture documents remain binding.

## 01. Purpose and scope

Deliver one reliable digital retail platform before scaling to additional independent stores.
Reuse the existing Next.js, React, TypeScript, Prisma, PostgreSQL, Neon, Better Auth, Tailwind, Stripe and Vercel architecture.
Preserve New, Second Story and existing Virtual Styling behavior.
No unnecessary rewrite, temporary security bypass or premature infrastructure expansion.
Production deployment and migrations require separate explicit approval.
The roadmap is a planning artifact, not evidence of completed implementation.

## 02. Version strategy

| Version | Scope | Acceptance |
|---|---|---|
| V0.1 | Foundation | Secure multi-tenant foundation |
| V0.2 | Digital Store | Product digitization |
| V0.3 | Retail Engine | Inventory and Native POS |
| V0.4 | Connected Commerce | Storefront, Marketplace and commercial cycle |
| V0.5 | Demo Ready | Complete integrated P0 demonstration |
| V1.0 | Commercial Ready | First approved commercial Store |
| V2.0 | Partner Ready | Repeatable partner onboarding |

V0.4 is split into two work packages, not two separate versions.
P0 defines the pilot baseline; P1 expands operational capabilities; P2 defines advanced development.
Independent seller payment capability must precede onboarding a second commercial seller. Amended 2026-12-19 by ADR-INDEX-025: before the first real online sale of an independent seller.

## 03. V0.1 Foundation

Planned tasks: 18.

Estimated working days: 15-26.

Dependencies: current code audit, approved architecture and isolated environments.
Store lifecycle: DRAFT, READY, ACTIVE, PAUSED, SUSPENDED, ARCHIVED.
Preserve the existing identity system and enforce server-side authorization.
Platform roles: OWNER and ADMIN.
Store roles: OWNER, MANAGER and STAFF with explicit operation permissions.
Platform privileged access must be justified, scoped and audited.
Store owners control payment settings and ownership transfers.
Managers receive delegated permissions.
Staff cannot grant themselves privileges or perform unauthorized financial operations.
Implement last-owner protection and immediate access revocation.
Use real isolated PostgreSQL tests with three independent stores.
Read installed Next.js documentation before implementation.
Do not enable unrelated product, POS or financial features prematurely.

| Task ID | Planned task |
|---|---|
| ROAD-FOUND-01 | Repeat the current repository and architecture audit |
| ROAD-FOUND-02 | Create a dedicated development branch |
| ROAD-FOUND-03 | Prepare isolated development and test environments |
| ROAD-FOUND-04 | Extend the Store data model safely |
| ROAD-FOUND-05 | Implement Store lifecycle and status controls |
| ROAD-FOUND-06 | Strengthen Better Auth authorization |
| ROAD-FOUND-07 | Implement a centralized permission catalog |
| ROAD-FOUND-08 | Implement employee management |
| ROAD-FOUND-09 | Implement employee invitations |
| ROAD-FOUND-10 | Manage stores and warehouse locations |
| ROAD-FOUND-11 | Assign employees to authorized locations |
| ROAD-FOUND-12 | Enforce server-side tenant isolation |
| ROAD-FOUND-13 | Implement critical operation audit history |
| ROAD-FOUND-14 | Implement the basic Platform Control Center |
| ROAD-FOUND-15 | Establish automated CI quality checks |
| ROAD-FOUND-16 | Implement real PostgreSQL integration tests |
| ROAD-FOUND-17 | Verify security and existing application regressions |
| ROAD-FOUND-18 | Accept V0.1 in Vercel Preview |

### Acceptance conditions

- Three independent test stores
- Private tenant data isolation
- Secure authentication
- Operation-level permissions
- Employee management
- Employee access revocation
- Last-owner protection
- Critical operation audit history
- Real PostgreSQL integration tests
- Zero TypeScript errors
- Zero ESLint errors and warnings
- All mandatory applicable tests pass
- Production build passes
- Vercel Preview verified
- Existing application regression checks pass

## 04. V0.2 Digital Store

Planned tasks: 22.

Estimated working days: 24-41.

Dependencies: accepted Foundation.
One Product may have multiple ProductVariant records.
Identical physical units of a variant are represented by quantity.
SKU uniqueness is scoped to Store.
Reuse existing GTIN, EAN, UPC and merchant identifiers.
Never fabricate official GTIN identifiers.
Generate internal QR or barcode identifiers when needed.
Individual physical item serialization is P1.
P0 supports manual identifier lookup and printable PDF labels.
Camera scanning and external scanner workflows are P1.
Import requires preview, validation, explicit confirmation and idempotency.
Stock changes from imports must use Inventory Engine after its acceptance.
Until then, inventory import remains staged or disabled.
Product publication remains subject to Store, Seller and channel eligibility.
Private media originals and approved public derivatives remain separated.
Use the approved media storage adapter architecture.
Prepare 1000 SKU for pilot acceptance and larger catalog tests later.
Future fitting metadata includes materials, size charts and garment measurements.
Accurate fit and 3D fitting are P2, not guaranteed by ordinary product photos.

| Task ID | Planned task |
|---|---|
| ROAD-DIGITAL-01 | Audit the existing product data model |
| ROAD-DIGITAL-02 | Extend Product and ProductVariant safely |
| ROAD-DIGITAL-03 | Implement categories brands and collections |
| ROAD-DIGITAL-04 | Enforce unique SKU within each Store |
| ROAD-DIGITAL-05 | Implement product identifiers |
| ROAD-DIGITAL-06 | Implement product creation and editing |
| ROAD-DIGITAL-07 | Manage size and color variants |
| ROAD-DIGITAL-08 | Localize product characteristics |
| ROAD-DIGITAL-09 | Implement secure product media uploads and storage |
| ROAD-DIGITAL-10 | Optimize product images |
| ROAD-DIGITAL-11 | Implement prices and price history |
| ROAD-DIGITAL-12 | Validate comparative prices and discounts |
| ROAD-DIGITAL-13 | Implement search filters and pagination |
| ROAD-DIGITAL-14 | Implement Excel and CSV import |
| ROAD-DIGITAL-15 | Implement import preview and validation |
| ROAD-DIGITAL-16 | Prevent duplicate and repeated import operations |
| ROAD-DIGITAL-17 | Implement assortment export |
| ROAD-DIGITAL-18 | Generate and print product labels |
| ROAD-DIGITAL-19 | Manage product publication readiness |
| ROAD-DIGITAL-20 | Adapt product management for mobile devices |
| ROAD-DIGITAL-21 | Test security and product business rules |
| ROAD-DIGITAL-22 | Accept V0.2 in Vercel Preview |

### Acceptance conditions

- Product creation and editing
- Correct size and color variants
- Store-scoped SKU uniqueness
- Existing barcode support
- Internal identifier generation
- Label printing
- Import of 1000 SKU
- Repeated import without duplicates
- Import preview and validation
- Assortment export
- Secure product media upload
- Price history
- Valid comparative prices and discounts
- Search and filters
- Store data isolation
- Four languages
- Seven responsive viewport widths
- All applicable tests pass
- Existing application regression checks pass
- Vercel Preview verified

## 05. V0.3 Retail Engine

Planned tasks: 27.

Estimated working days: 28-47.

Dependencies: accepted Foundation and Digital Store.
All sales channels must use the same Inventory Engine.
Physical stock equals available plus temporary reserved plus committed plus unavailable.
Inbound stock is separate.
Payment confirmation moves reserved stock into committed stock.
Physical deduction occurs on confirmed handover.
Native POS must reserve stock before completing a sale.
Release allocations to their original locations.
Use database constraints, atomic transactions and conditional updates.
Use deterministic locking, bounded retry and complete rollback.
Protect all operations with idempotency and audit history.
P0 includes Native POS and controlled receipts, corrections and returns.
P1 includes external POS, transfers and expanded stocktaking.
Periodic synchronization cannot guarantee prevention of double sales.
Do not permit offline unverified sales.
Reservation TTL and payment session termination require explicit implementation design.
Late payment scenarios must be reconciled without silent overselling.
All thirty INV-QA scenarios remain binding.
Payment-dependent scenarios receive final verification in V0.4.

| Task ID | Planned task |
|---|---|
| ROAD-RETAIL-01 | Audit the existing inventory service |
| ROAD-RETAIL-02 | Extend InventoryLevel |
| ROAD-RETAIL-03 | Implement database integrity constraints |
| ROAD-RETAIL-04 | Implement InventoryMovement ledger |
| ROAD-RETAIL-05 | Implement a unified inventory operation service |
| ROAD-RETAIL-06 | Enforce inventory operation idempotency |
| ROAD-RETAIL-07 | Implement stock receipts |
| ROAD-RETAIL-08 | Initialize stock through controlled operations |
| ROAD-RETAIL-09 | Manage inventory by authorized location |
| ROAD-RETAIL-10 | Implement standalone StockReservation |
| ROAD-RETAIL-11 | Implement ReservationAllocation |
| ROAD-RETAIL-12 | Implement temporary reservation expiration |
| ROAD-RETAIL-13 | Implement automatic expired reservation recovery |
| ROAD-RETAIL-14 | Confirm committed inventory obligations |
| ROAD-RETAIL-15 | Release reservations to original locations |
| ROAD-RETAIL-16 | Deduct physical inventory on handover |
| ROAD-RETAIL-17 | Receive and inspect returned products |
| ROAD-RETAIL-18 | Implement controlled inventory corrections |
| ROAD-RETAIL-19 | Reconcile balances with the inventory ledger |
| ROAD-RETAIL-20 | Implement Native POS interface |
| ROAD-RETAIL-21 | Search products by SKU and barcode |
| ROAD-RETAIL-22 | Complete POS sales safely |
| ROAD-RETAIL-23 | Implement POS operation history |
| ROAD-RETAIL-24 | Implement PostgreSQL integration tests |
| ROAD-RETAIL-25 | Test concurrent sales |
| ROAD-RETAIL-26 | Test recovery after operational failures |
| ROAD-RETAIL-27 | Accept V0.3 in Vercel Preview |

### Acceptance conditions

- 100 concurrent requests for one available unit yield one successful reservation
- 100 independent one-unit requests for 50 units yield 50 successful reservations
- 100 retries with one idempotency key yield one logical operation
- Concurrent Native POS and online sales do not oversell under unified control
- Cancellation releases the exact original location allocations
- Transaction failure rolls back all related changes
- Repeated handover does not deduct inventory twice
- Damaged returns remain unavailable
- Unauthorized cross-store inventory access is denied
- Ledger reconciliation has zero unexplained differences

## 06. V0.4 Storefront and Marketplace

Planned tasks: 29.

Estimated working days: 26-43.

Dependencies: accepted Product Engine and Inventory Engine.
Use one universal Storefront template with configurable branding.
Support individual Storefront and shared Outlet Marketplace publication.
Only eligible public products from authorized stores and sellers enter Marketplace.
No duplicated product source records across channels.
Private Store operations and customer records remain isolated.
P0 checkout is limited to one Store per order.
Cross-store discovery is supported without a multi-store checkout.
P2 introduces multi-store cart and independent suborders.
Preserve the existing Header, New, Second Story and Virtual Styling.
Implement PostgreSQL search, combined variant filters and server pagination.
CatalogProjection is derived data, not the authoritative stock or price source.
Recheck availability and prices on the server during checkout.
Custom domains require verification before activation.
Full V0.4 acceptance also requires the ORDER work package.

| Task ID | Planned task |
|---|---|
| ROAD-COMMERCE-01 | Audit the existing Storefront |
| ROAD-COMMERCE-02 | Audit the existing Outlet |
| ROAD-COMMERCE-03 | Implement a universal storefront template |
| ROAD-COMMERCE-04 | Implement individual Store branding |
| ROAD-COMMERCE-05 | Configure storefront addresses and domains |
| ROAD-COMMERCE-06 | Manage publication channels |
| ROAD-COMMERCE-07 | Validate publication permissions |
| ROAD-COMMERCE-08 | Implement the shared Outlet Marketplace catalog |
| ROAD-COMMERCE-09 | Implement the directory of participating stores |
| ROAD-COMMERCE-10 | Implement individual Store pages |
| ROAD-COMMERCE-11 | Implement categories and collections |
| ROAD-COMMERCE-12 | Implement server-side product search |
| ROAD-COMMERCE-13 | Implement combined catalog filters |
| ROAD-COMMERCE-14 | Implement server-side sorting and pagination |
| ROAD-COMMERCE-15 | Optimize CatalogProjection |
| ROAD-COMMERCE-16 | Implement product cards |
| ROAD-COMMERCE-17 | Implement product image galleries |
| ROAD-COMMERCE-18 | Select available size and color combinations |
| ROAD-COMMERCE-19 | Display verified discounts |
| ROAD-COMMERCE-20 | Synchronize displayed product availability |
| ROAD-COMMERCE-21 | Implement wishlist |
| ROAD-COMMERCE-22 | Implement Store-isolated cart |
| ROAD-COMMERCE-23 | Prepare customer account interfaces |
| ROAD-COMMERCE-24 | Implement SEO and Open Graph |
| ROAD-COMMERCE-25 | Support four languages |
| ROAD-COMMERCE-26 | Verify responsive design and accessibility |
| ROAD-COMMERCE-27 | Test catalog performance |
| ROAD-COMMERCE-28 | Verify security and existing regressions |
| ROAD-COMMERCE-29 | Accept commerce interfaces in Vercel Preview |

### Acceptance conditions

- Three independent test stores
- Individual Store branding
- Universal storefront template
- Shared Outlet Marketplace
- Store directory
- No duplicate source product records
- Controlled publication
- No unauthorized private data exposure
- Correct product availability
- Valid discounts
- Combined catalog filters
- Server-side search and pagination
- Wishlist and Store-isolated cart
- Four languages
- Seven responsive viewport widths
- WCAG 2.2 AA applicable requirements
- SEO and Open Graph
- Applicable performance targets
- No regressions in New Second Story or Virtual Styling
- All applicable tests and Preview checks pass

## 07. V0.4 Orders Payments Delivery Returns

Planned tasks: 35.

Estimated working days: 30-50.

Dependencies: accepted Inventory Engine and commerce interfaces.
Use independent Order, Payment, Fulfillment, Delivery, Return and Refund states.
Preserve immutable order price, tax and shipping snapshots.
Verify provider identity, event signature, amount, currency and Store.
Deduplicate payment sessions and durable payment events.
Stripe Test is mandatory for demonstration.
Production must fail closed if commercial payment configuration is missing.
Guest order access requires secure buyer authorization.
Do not release unpaid reservations before safe payment session termination.
Support interrupted checkout and late payment reconciliation.
Return of goods and refund of money are independent operations.
Refund limits include successful and pending refunds.
P0 delivery supports configurable domestic postal delivery.
Shipping zones support country, region and postal destination architecture.
Pickup, local delivery and international delivery are P1.
International activation requires tax, customs and commercial verification.
P0 includes purchase confirmation and derived operational tasks.
Automated transactional notifications and commercial documents are P1.
All forty ORD-QA scenarios remain binding.
Independent seller payment accounts are required before the second commercial seller. Amended 2026-12-19 by ADR-INDEX-025: before the first real online sale of an independent seller.
Stripe Connect remains a candidate, not a selected final payment model.

| Task ID | Planned task |
|---|---|
| ROAD-ORDER-01 | Audit existing order and payment services |
| ROAD-ORDER-02 | Extend the Order model safely |
| ROAD-ORDER-03 | Preserve immutable product price and tax snapshots |
| ROAD-ORDER-04 | Implement independent commercial state machines |
| ROAD-ORDER-05 | Implement order status history |
| ROAD-ORDER-06 | Implement secure order creation |
| ROAD-ORDER-07 | Prevent duplicate order creation |
| ROAD-ORDER-08 | Integrate with Inventory Engine |
| ROAD-ORDER-09 | Implement guest checkout |
| ROAD-ORDER-10 | Implement customer identity |
| ROAD-ORDER-11 | Secure customer order history access |
| ROAD-ORDER-12 | Configure shipping zones |
| ROAD-ORDER-13 | Calculate shipping rates on the server |
| ROAD-ORDER-14 | Validate final order totals |
| ROAD-ORDER-15 | Implement Payment and PaymentAttempt |
| ROAD-ORDER-16 | Create payment sessions safely |
| ROAD-ORDER-17 | Verify Stripe webhook authenticity |
| ROAD-ORDER-18 | Implement a durable payment event ledger |
| ROAD-ORDER-19 | Prevent duplicate payment event processing |
| ROAD-ORDER-20 | Separate Test and Live payment environments |
| ROAD-ORDER-21 | Handle failed and late payments |
| ROAD-ORDER-22 | Recover interrupted checkout |
| ROAD-ORDER-23 | Implement safe order cancellation |
| ROAD-ORDER-24 | Implement order picking |
| ROAD-ORDER-25 | Confirm physical product handover |
| ROAD-ORDER-26 | Implement fulfillment history |
| ROAD-ORDER-27 | Manage physical product returns |
| ROAD-ORDER-28 | Implement full monetary refunds |
| ROAD-ORDER-29 | Implement partial monetary refunds |
| ROAD-ORDER-30 | Enforce refund amount limits |
| ROAD-ORDER-31 | Implement financial reconciliation |
| ROAD-ORDER-32 | Implement purchase confirmation and employee tasks |
| ROAD-ORDER-33 | Execute integration and concurrency tests |
| ROAD-ORDER-34 | Verify security and existing regressions |
| ROAD-ORDER-35 | Complete V0.4 acceptance in Vercel Preview |

### Acceptance conditions

- No duplicate order for the same operation
- No duplicate monetary charge for the same operation
- No duplicate inventory deduction
- No payment with manipulated server totals
- No unauthorized order access
- No simulated payment in Production
- No unauthorized refund
- No refund exceeding confirmed payment
- All mandatory applicable payment scenarios pass
- Critical financial operations have durable history
- Safe failure recovery
- Payment provider reconciliation
- Four languages and responsive interfaces
- All applicable tests pass
- Existing application regression checks pass

## 08. V0.5 Business Center and Mobile Workspace

Planned tasks: 34.

Estimated working days: 29-48.

Dependencies: accepted V0.4 and its underlying services.
Business Center sections: Overview, Products, Inventory, POS, Orders, Customers, Returns, Finance, Analytics, Team, Storefront, Settings.
Reuse existing services rather than duplicate business logic.
Dashboard indicators must distinguish payments, refunds, fees and sales.
Amounts after fees are not necessarily profit or bank payouts.
Operational tasks must derive from authorized Store data.
Mobile navigation: Home, Products, Scan, Orders, More.
P0 mobile includes product creation, photos, manual identifier search, receipts, POS, picking and returns.
P1 includes camera scanning, external scanners, PWA, mobile stocktaking and push notifications.
Do not develop separate native iOS and Android applications for the pilot.
UI visibility is not a substitute for server-side authorization.
Apply DE, FR, IT and EN localization.
Verify widths 360, 390, 768, 1024, 1280, 1440 and 1920 CSS pixels.
Apply applicable WCAG 2.2 AA requirements and real device testing.
Easy Shopping Test uses five participants including older and inexperienced shoppers.
All five must independently complete all seven approved tasks.
Verify monitoring, reserve recovery, financial reconciliation and restoration.
Demo Ready uses test data and Stripe Test only.

| Task ID | Planned task |
|---|---|
| ROAD-BUSINESS-01 | Audit the existing administrative interface |
| ROAD-BUSINESS-02 | Implement a unified Business Center design |
| ROAD-BUSINESS-03 | Implement responsive workspace navigation |
| ROAD-BUSINESS-04 | Implement Overview dashboard |
| ROAD-BUSINESS-05 | Implement reporting period selection |
| ROAD-BUSINESS-06 | Implement basic sales indicators |
| ROAD-BUSINESS-07 | Implement actionable operational tasks |
| ROAD-BUSINESS-08 | Integrate Products workspace |
| ROAD-BUSINESS-09 | Integrate Inventory workspace |
| ROAD-BUSINESS-10 | Integrate Native POS |
| ROAD-BUSINESS-11 | Integrate order management |
| ROAD-BUSINESS-12 | Implement customers and purchase history |
| ROAD-BUSINESS-13 | Integrate return management |
| ROAD-BUSINESS-14 | Integrate financial control |
| ROAD-BUSINESS-15 | Implement basic sales channel analytics |
| ROAD-BUSINESS-16 | Integrate employee management |
| ROAD-BUSINESS-17 | Implement Storefront settings |
| ROAD-BUSINESS-18 | Implement Store settings |
| ROAD-BUSINESS-19 | Display critical integration health |
| ROAD-BUSINESS-20 | Implement mobile navigation |
| ROAD-BUSINESS-21 | Implement mobile quick actions |
| ROAD-BUSINESS-22 | Implement mobile product management |
| ROAD-BUSINESS-23 | Implement mobile inventory operations |
| ROAD-BUSINESS-24 | Implement mobile POS |
| ROAD-BUSINESS-25 | Implement mobile order picking |
| ROAD-BUSINESS-26 | Adapt interfaces to authorized permissions |
| ROAD-BUSINESS-27 | Localize the workspace in four languages |
| ROAD-BUSINESS-28 | Verify responsive design and accessibility |
| ROAD-BUSINESS-29 | Monitor critical operations |
| ROAD-BUSINESS-30 | Verify backup and recovery |
| ROAD-BUSINESS-31 | Execute comprehensive application tests |
| ROAD-BUSINESS-32 | Execute Easy Shopping Test |
| ROAD-BUSINESS-33 | Verify all applicable P0 requirements |
| ROAD-BUSINESS-34 | Complete Demo Ready acceptance |

### Acceptance conditions

- Twelve Business Center sections within P0 scope
- Correct dashboard indicators
- Operational tasks derived from real system state
- Product and media management
- Inventory and reservation management
- Working Native POS
- Complete online order lifecycle
- Controlled returns
- Financial reconciliation
- Employee management and permissions
- Mobile Workspace
- Four languages
- Seven responsive viewport widths
- Easy Shopping Test completed independently by all five participants
- Mandatory security scenarios pass
- Mandatory inventory and payment scenarios pass
- Performance verification
- Data recovery verification
- Existing application regression checks pass
- Demo Ready acceptance in Preview

## 09. V1.0 Commercial Ready

Planned tasks: 30.

Estimated working days: 22-47.

Dependencies: accepted Demo Ready and an identified commercial partner.
Preferred pilot: one fashion, footwear or accessories store in Ticino.
Target assortment: 500 to 1500 SKU; one location; one to five employees.
CHF and domestic Swiss delivery are the initial commercial scope.
FoxTown is a potential partner channel, not a confirmed agreement.
The first partner may be any suitable independent Store.
Verify seller identity, contracts, payment recipient and legal responsibilities.
Review Swiss tax, privacy, returns, accounting and product image rights.
Review GDPR applicability and cross-border data processing where relevant.
Obtain independent critical security review.
Verify Production infrastructure, backup and restoration.
Train employees and verify independent task completion.
Reconcile physical inventory before opening sales.
Do not deploy or migrate Production without explicit approval.
Execute the first nineteen applicable release gates before publication.
Execute Production Smoke Test after publication.
Observe the pilot for thirty calendar days before further expansion.

| Task ID | Planned task |
|---|---|
| ROAD-PILOT-01 | Confirm Demo Ready acceptance |
| ROAD-PILOT-02 | Select the first commercial partner |
| ROAD-PILOT-03 | Audit existing Store operations |
| ROAD-PILOT-04 | Agree the commercial business model |
| ROAD-PILOT-05 | Complete legal review |
| ROAD-PILOT-06 | Verify tax and accounting requirements |
| ROAD-PILOT-07 | Verify the payment business model |
| ROAD-PILOT-08 | Complete independent critical security review |
| ROAD-PILOT-09 | Prepare Production infrastructure |
| ROAD-PILOT-10 | Verify backup and recovery |
| ROAD-PILOT-11 | Register the first real Store |
| ROAD-PILOT-12 | Configure employees and permissions |
| ROAD-PILOT-13 | Configure the physical retail location |
| ROAD-PILOT-14 | Configure Store branding |
| ROAD-PILOT-15 | Connect the Store domain |
| ROAD-PILOT-16 | Prepare the product assortment |
| ROAD-PILOT-17 | Import products and photographs |
| ROAD-PILOT-18 | Verify prices and discounts |
| ROAD-PILOT-19 | Reconcile physical inventory |
| ROAD-PILOT-20 | Configure Native POS |
| ROAD-PILOT-21 | Configure commercial payments |
| ROAD-PILOT-22 | Configure delivery and return policies |
| ROAD-PILOT-23 | Train employees |
| ROAD-PILOT-24 | Execute controlled sales scenarios |
| ROAD-PILOT-25 | Verify all mandatory LAUNCH requirements |
| ROAD-PILOT-26 | Obtain explicit owner launch approval |
| ROAD-PILOT-27 | Launch commercial operations |
| ROAD-PILOT-28 | Execute Production Smoke Test |
| ROAD-PILOT-29 | Monitor and support the first 30 days |
| ROAD-PILOT-30 | Prepare the final pilot Store report |

### Acceptance conditions

- All thirty LAUNCH conditions completed
- Commercial model legally reviewed
- Real payments verified
- Physical and online sales synchronized
- Employees independently complete assigned operations
- No unresolved critical defects
- Financial reconciliation verified
- Backup and recovery verified
- First thirty days of pilot evidence collected
- Repeatable onboarding procedure documented
- Independent payment model verified before the next commercial seller
- Explicit approval for further expansion

## 10. V2.0 Partner Ready

Planned tasks: 24.

Estimated duration: pending pilot evidence.

Dependencies: accepted commercial pilot and thirty-day evidence.
Expand in controlled stages: one, three, ten, fifty and one hundred or more stores.
Independent payment capability is a hard gate before a second commercial seller. Amended 2026-12-19 by ADR-INDEX-025: before the first real online sale of an independent seller.
Use one codebase and repeatable Store provisioning.
Do not clone repositories for individual partners.
Implement automated readiness checks and the sixteen PARTNER requirements.
Validate performance using 1000, 10000 and 100000 SKU scenarios.
Introduce external POS only with explicit synchronization guarantees.
International delivery remains subject to country-specific activation checks.
Automate onboarding and support before expanding operational headcount.
Subscription and commission tariffs require separate commercial approval.
V2.0 does not require P2 multi-store checkout or virtual fitting.
Duration remains subject to measured pilot results and implementation estimates.

| Task ID | Planned task |
|---|---|
| ROAD-PARTNER-ROAD-01 | Analyze the first commercial pilot |
| ROAD-PARTNER-ROAD-02 | Standardize partner onboarding |
| ROAD-PARTNER-ROAD-03 | Implement automated partner registration |
| ROAD-PARTNER-ROAD-04 | Automate Store and workspace provisioning |
| ROAD-PARTNER-ROAD-05 | Implement a storefront setup wizard |
| ROAD-PARTNER-ROAD-06 | Enable independent assortment import |
| ROAD-PARTNER-ROAD-07 | Automate readiness checks |
| ROAD-PARTNER-ROAD-08 | Implement independent seller payment accounts |
| ROAD-PARTNER-ROAD-09 | Implement platform subscriptions and billing |
| ROAD-PARTNER-ROAD-10 | Implement Marketplace commission accounting |
| ROAD-PARTNER-ROAD-11 | Expand Platform Control Center |
| ROAD-PARTNER-ROAD-12 | Expand integration health monitoring |
| ROAD-PARTNER-ROAD-13 | Integrate existing external POS systems |
| ROAD-PARTNER-ROAD-14 | Enable camera and external scanner workflows |
| ROAD-PARTNER-ROAD-15 | Implement PWA and mobile stocktaking |
| ROAD-PARTNER-ROAD-16 | Expand notification capabilities |
| ROAD-PARTNER-ROAD-17 | Implement international delivery |
| ROAD-PARTNER-ROAD-18 | Expand business analytics |
| ROAD-PARTNER-ROAD-19 | Monitor infrastructure expenditure |
| ROAD-PARTNER-ROAD-20 | Execute load tests with 100000 SKU |
| ROAD-PARTNER-ROAD-21 | Connect the controlled partner group |
| ROAD-PARTNER-ROAD-22 | Verify all sixteen PARTNER requirements |
| ROAD-PARTNER-ROAD-23 | Prepare scalable partner support operations |
| ROAD-PARTNER-ROAD-24 | Complete Partner Ready acceptance |

## 11. Delivery dependencies

Foundation precedes Digital Store.
Digital Store precedes Retail Engine.
Retail Engine precedes Connected Commerce.
Commerce interfaces and commercial order processing jointly complete V0.4.
Business Center integrates previously accepted services.
Demo Ready precedes commercial onboarding.
Commercial acceptance and pilot evidence precede partner expansion.
Independent seller payments precede the second commercial seller. Amended 2026-12-19 by ADR-INDEX-025: before the first real online sale of an independent seller.
Security, testing and operational readiness are continuous activities.
Do not defer critical safety controls to the final release.

## 12. Engineering execution

Work in small independently verifiable steps.
Read AGENTS.md and applicable installed Next.js documentation.
Audit current implementation before each change.
Prefer reuse over unnecessary replacement.
Use explicit development branches when implementation is authorized.
Do not create all proposed data models simultaneously.
Use Expand, Migrate, Validate, Switch and Contract.
Preserve existing products, orders, users and storefront behavior.
Use isolated PostgreSQL integration environments.
Never use Production data for destructive testing.
Never disclose credentials or secrets.
Record changed files, tests, risks and the next step after each operation.
Require explicit approval before Production migrations or deployment.

## 13. Quality and traceability

The 100 business rules remain binding.
The 70 documented model specifications remain the design baseline.
The 297 quality identifiers remain binding within their applicable scope.
The roadmap task identifiers do not replace business rules or quality requirements.
Use QA, CODE, SEC-REQ, ISO, INV-QA, ORD-QA, UI-QA, PERF, OPS, RELEASE, LAUNCH and PARTNER registers.
Map implementation tasks to applicable requirements before development.
Track evidence rather than treating a planned task as a completed feature.
All mandatory applicable tests must pass.
Critical tenant isolation, stock integrity and payment integrity failures block release.
Coverage targets: business core lines at least 90 percent and branches at least 85 percent; application lines at least 80 percent.
Coverage alone is not evidence of correctness.
Performance targets remain subject to documented workload and environment.
Catalog API p95 target: 300 ms.
Search API p95 target: 500 ms.
Identifier lookup target: less than one second.
Core Web Vitals targets: LCP p75 at most 2.5 seconds, CLS at most 0.1, INP p75 at most 200 ms.
Availability target: 99.9 percent monthly.
Database RPO target: five minutes.
Critical recovery RTO target: sixty minutes.
Media RPO target: twenty-four hours.
Media RTO target: four hours.
Provider capabilities must be verified before commercial commitments.

## 14. Development schedule

| Work package | Minimum days | Maximum days |
|---|---:|---:|
| Foundation | 15 | 26 |
| Digital Store | 24 | 41 |
| Retail Engine | 28 | 47 |
| Storefront and Marketplace | 26 | 43 |
| Orders and payments | 30 | 50 |
| Business Center and Mobile | 29 | 48 |
| Commercial preparation | 22 | 47 |
| Demo Ready total | 152 | 255 |
| Commercial Ready total | 174 | 302 |

The estimates assume full-time sequential implementation.
An estimated working day contains eight hours.
At approximately twenty-two working days per month, Demo Ready requires roughly seven to twelve months.
Commercial Ready requires roughly eight to fourteen months before external delays.
Add thirty calendar days of commercial pilot observation.
Partner Ready duration is not yet estimated.
These are planning ranges, not guaranteed deadlines.
Re-audit existing code to measure reusable implementation.
Do not assume a reuse discount without evidence.
For scenario planning: months = working days * 8 * (1 - reuse fraction) / weekly hours / 4.345.
External partner selection, provider approval and legal review may extend the schedule.

## 15. Solo development and specialist support

The project owner leads architecture, implementation, design, testing and documentation with AI assistance.
The owner handles initial partner onboarding and employee training.
Do not hire a permanent development team prematurely.
Obtain independent specialist review for critical security, legal, tax and payment matters.
Advanced virtual fitting may require specialist engineering.
The owner must retain responsibility for reviewing and accepting AI-generated changes.
Operational support capacity must be measured before expansion.
The development schedule does not include continuous emergency support.

## 16. First Store digitization

Pilot planning assumptions: 1000 SKU, approximately two SKU per product model.
Reuse supplier data and photographs when authorized.
Prefer existing labels and identifiers.
Prepare missing photographs and product characteristics.
Import and validate the assortment before commercial activation.
Reconcile physical stock through controlled inventory operations.
Estimated digitization effort in person-hours:
- SKU processing: SKU count divided by 150.
- Missing model preparation: six minutes per missing model.
- Model verification: two minutes per model.
- SKU verification: thirty seconds per SKU.
- Initial setup: four hours.

Estimated working days equal person-hours divided by staff count and seven productive hours.
The formula assumes work can be distributed efficiently.
It does not fully account for counting multiple physical units, difficult photography or incomplete supplier data.
Measure actual effort during the pilot.

## 17. Employee training

| Training activity | Minutes |
|---|---:|
| Introduction | 20 |
| Product search and editing | 30 |
| Native POS | 40 |
| Stock receipts | 30 |
| Online order processing | 30 |
| Returns | 30 |
| Mobile Workspace | 20 |
| Independent assessment | 40 |
| Total | 240 |

Employees must independently complete their authorized operations.
Training duration is an initial estimate.

## 18. Commercial pilot measurement

Observe the first thirty calendar days.
Target inventory accuracy: at least 99.5 percent.
Define the measurement denominator and reconciliation procedure before launch.
Target double sales under unified synchronous stock control: zero.
Target unexplained financial discrepancies: CHF 0.
Target critical security violations: zero.
Target monthly availability: 99.9 percent.
Target successful employee training: 100 percent.
Measure online sales, Marketplace sales, conversion and average order value.
Measure fulfillment time and employee time savings.
These targets do not relax the requirement for zero unexplained inventory ledger discrepancies.
Investigate every material physical inventory discrepancy.
Publish pilot evidence only with appropriate partner authorization.

## 19. Infrastructure budget

All amounts are illustrative CHF monthly planning reserves.
They are not verified provider tariffs.

| Scale | Minimum | Maximum |
|---|---:|---:|
| Development and demonstration | 30 | 100 |
| One commercial Store | 50 | 150 |
| Three stores | 80 | 200 |
| Ten stores | 150 | 400 |
| Fifty stores | 400 | 1200 |
| One hundred stores | 800 | 2500 |
| Five hundred stores | 3000 | 10000 |

Existing services: Vercel, Neon, Stripe and GitHub.
Planned media storage candidate: Cloudflare R2.
Monitoring and transactional email providers require separate selection.
Do not purchase services before confirmed need.
Infrastructure costs depend on traffic, database usage, media, backups and integration workload.
The ranges exclude payment fees, salaries, taxes, legal services, AI subscriptions and marketing.
Verify current provider pricing before procurement.

## 20. Commercial launch budget

| Cost item | Minimum CHF | Maximum CHF |
|---|---:|---:|
| Legal review | 1000 | 3000 |
| Independent security review | 2000 | 6000 |
| Tax and payment consultation | 500 | 1500 |
| Retail equipment | 150 | 500 |
| Three months of infrastructure | 150 | 450 |
| Domain and additional expenses | 100 | 300 |
| Contingency | 1000 | 2000 |
| Total | 4900 | 13750 |

These are unverified planning estimates, not supplier quotations.
The owner's labor, assortment digitization and living expenses are excluded.
Actual funding requirements must include development-period operating costs.
Obtain appropriate quotations before making commercial commitments.

## 21. Revenue model hypotheses

Potential revenue streams:
- Monthly platform subscription.
- Commission on Marketplace-attributed sales.
- Store onboarding and digitization services.
- Additional integrations, automation and analytics.

Do not assume a commission on every physical Store sale.
Illustrative subscription: CHF 99 per Store per month.
Illustrative Marketplace commission: three percent.
Illustrative eligible monthly Marketplace turnover: CHF 3000 per Store after returned sales.
Illustrative monthly platform revenue per Store: CHF 189.
These values are not approved commercial tariffs.
Validate merchant willingness to pay and customer acquisition economics.
Verify legal and payment implications before charging commissions.

## 22. Financial planning formulas

Monthly subscription revenue = stores * subscription.
Monthly commission revenue = stores * eligible Marketplace turnover * commission rate.
Total recurring revenue = subscription revenue + commission revenue.
Monthly modeled costs = fixed costs + stores * variable cost + labor cost.
Modeled balance = recurring revenue - modeled costs.
Contribution per Store = subscription + eligible turnover * commission rate - variable cost.
Break-even stores = ceiling((fixed costs + labor cost) / contribution per Store).
The break-even formula requires positive contribution per Store.
Do not confuse modeled balance with net profit.
Include taxes, payment fees, marketing, refunds, churn and other actual costs in commercial forecasts.

Illustrative baseline:
- Stores: 10.
- Subscription: CHF 99.
- Marketplace turnover per Store: CHF 3000.
- Commission: three percent.
- Fixed costs: CHF 300.
- Variable costs: CHF 15 per Store.
- Labor costs: CHF 0 for the initial simplified calculation.
- Monthly recurring revenue: CHF 1890.
- Modeled monthly costs: CHF 450.
- Modeled balance before omitted costs: CHF 1440.
- Modeled break-even: two stores.

The zero labor assumption is not a sustainable long-term operating model.

## 23. Revenue scale scenarios

| Stores | Monthly CHF | Annual CHF |
|---:|---:|---:|
| 1 | 189 | 2268 |
| 3 | 567 | 6804 |
| 10 | 1890 | 22680 |
| 25 | 4725 | 56700 |
| 50 | 9450 | 113400 |
| 100 | 18900 | 226800 |
| 186 | 35154 | 421848 |
| 500 | 94500 | 1134000 |

All scenarios assume constant subscription and eligible Marketplace turnover.
Annual figures assume twelve full months at the stated Store count.
They are gross platform revenue scenarios, not profit or forecasts.
The 186-store scenario is illustrative and does not imply a FoxTown agreement.

## 24. Operational support capacity

Monthly support hours = active stores * support hours per Store + new stores * onboarding hours per Store.
Full-time equivalent = monthly support hours divided by 160.
Illustrative baseline: ten active stores, two support hours per Store, two new stores, sixteen onboarding hours per new Store.
Result: fifty-two operational hours per month.
Development, marketing, administration and incidents are excluded.

Indicative organization:
- One to three stores: owner-led operation.
- Four to ten stores: owner-led operation with specialist support when required.
- Eleven to twenty-five stores: consider onboarding and support assistance.
- Twenty-six to fifty stores: consider a small operational team.
- Fifty-one to one hundred stores: dedicated support and development capacity.
- More than one hundred stores: organizational expansion based on measured workload.

Do not hire solely because a Store count threshold has been reached.
Base decisions on actual support load, revenue and service requirements.

## 25. Long-term development

V1: Digital Retail.
V2: Connected Retail Network.
V3: Intelligent Shopping with recommendations, AI stylist and cross-store outfits.
V4: Virtual Fitting Ecosystem with personal avatar and size recommendations.
V3 and V4 are future P2 directions.
Visual garment simulation and physical size prediction are separate problems.
Do not promise accurate fit without suitable measurements and validation.
Body measurements and fitting data require explicit privacy and security design.
Multi-store checkout, suborders, commissions and settlement require separate commercial architecture.
Preserve existing Virtual Styling while introducing future capabilities.

## 26. Release boundaries and risks

No Production changes are authorized by this roadmap.
No migrations are authorized by this roadmap.
No commercial tariffs are approved by this roadmap.
No external provider prices or capabilities are guaranteed.
No commercial partner agreement is confirmed.
No implementation or test execution is claimed by this document.
Before development, repeat the current code audit and map completed or partially implemented capabilities.
Avoid duplicate work across versions.
Before commercial launch, obtain independent review and verify all applicable LAUNCH conditions.
Before expansion, verify independent seller payment handling and all applicable PARTNER conditions.
Independent seller payments are required earlier, before the first real online sale of an independent seller (ADR-INDEX-025).
Record deviations through the architecture decision register.

## 27. Task register summary

| Work package | Tasks |
|---|---:|
| V0.1 Foundation | 18 |
| V0.2 Digital Store | 22 |
| V0.3 Retail Engine | 27 |
| V0.4 Storefront and Marketplace | 29 |
| V0.4 Orders Payments Delivery Returns | 35 |
| V0.5 Business Center and Mobile Workspace | 34 |
| V1.0 Commercial Ready | 30 |
| V2.0 Partner Ready | 24 |
| Total | 219 |

Demo Ready cumulative tasks: 165.
Commercial Ready cumulative tasks: 195.
Partner Ready cumulative tasks: 219.

Task status: planned; current implementation coverage requires a fresh audit.

## 28. Execution packages A–J (overlay, revised 2026-12-19)

Status: ACCEPTED sequence (owner decision K1–K4,
2026-12-19), subject to the final joint architecture
acceptance. This is an execution order over the existing
register, not a second roadmap. No task identifier is
created, renamed or removed. Each of the 219 tasks has
exactly one primary package. Statuses: 09-progress.md §03.

Package letters keep their names; the execution order is
given in §28.1 and differs from alphabetical order.

Reserve & Collect (ADR-INDEX-027) and the inventory
freshness policy (OPEN-009) are PROPOSED and are not part
of the mandatory launch path (§28.4).

Effort: person-days of eight hours from the §14 ranges
minus evidenced reuse only. These are effort estimates,
not calendar dates, durations or guaranteed deadlines.
Calendar time depends on available working hours (§14
formula), reviews, acceptance, partners, providers and
legal or tax answers, which are excluded.

### 28.1. Execution order

Mandatory path:

A → B → D → E → C (acceptance) → G → F1 (Demo Ready)
→ F2 (first commercial pilot, V1.0) → H → I → J

Runs in parallel, outside the critical path:

- Platform UX line: interface work of C, F1 and the
  shared components from the start (§31).
- Partner discovery and commercial preparation:
  ROAD-PILOT-02 … 06 as owner activities from now (§30);
  their acceptance stays in F2.
- Tax and legal review for ADR-INDEX-025: from now; its
  result is an acceptance condition of G and F2.

### 28.2. Dependency rules

- A development dependency means the work cannot be
  built correctly before the prerequisite exists.
- An acceptance dependency means the package can be
  built earlier but can only be accepted after the
  prerequisite is accepted.
- Interface work never waits for an acceptance
  dependency: it is built against existing server
  contracts or synthetic data in Preview and accepted
  together with its server package.
- Owner activities (discovery, contracts, photographs,
  legal and tax review) have no development dependency.

| Package | Development may start after | Acceptance requires |
|---|---|---|
| A | — | — |
| B | A: ROAD-FOUND-05, 12, 13 implemented | A |
| D | A: ROAD-FOUND-07, 12 implemented; B: ROAD-COMMERCE-06, 07 for ROAD-DIGITAL-19 | A, B |
| E | A; D: ROAD-DIGITAL-04, 05 for POS and barcodes | A, D |
| C | Interface: none. Server parts: B | B, D, E |
| G | E: ROAD-RETAIL-10 … 13 | E, C; for live payments also ADR-INDEX-025 / OPEN-004 and the tax review |
| F1 | Interface: none. Server parts: the integrated services | A, B, C, D, E, G |
| F2 | Operational; ROAD-PILOT-02 … 06 from now | F1; ADR-INDEX-025 resolved; all applicable LAUNCH and RELEASE; owner launch approval |
| H | F2 evidence for ROAD-PARTNER-ROAD-01; ROAD-PARTNER-ROAD-11, 12 after A | F2 |
| I | D (catalog projection) | H |
| J | H; a new ADR and new tasks per capability or market | H |

Edges for verification (prerequisite → package):
A→B, A→D, B→D, A→E, D→E, B→C, D→C, E→C, E→G, C→G,
A→F1, B→F1, C→F1, D→F1, E→F1, G→F1, F1→F2, F2→H,
A→H, D→I, H→I, H→J. The graph is acyclic (§28.5).

### 28.3. Packages

#### A. Secure Foundation

- Tasks (19): ROAD-FOUND-01 … 18; ROAD-BUSINESS-16.
- Done or partial: FOUND-01, 02 VERIFIED; FOUND-04
  IMPLEMENTED (OUT-1); FOUND-13 IN_PROGRESS (OUT-2,
  OUT-2.4 not accepted); partial baseline for FOUND-03,
  05, 06, 07, 10, 12, 14, 16, 17.
- Missing: AR-OUT-2.4-1 decision; OUT-2.4 acceptance;
  server enforcement of Store.status and kind in every
  route, API and action; DEMO/COMMERCIAL separation;
  removal of the unused Basic Auth module and legacy
  StaffUser (TECH-15); central permission catalog
  (TECH-16, TECH-17); employees, invitations, locations
  and assignment; minimal Platform Control Center
  (activate, pause, with audit); CI; two-store
  PostgreSQL isolation evidence (TECH-20); employee
  management in the workspace (BUSINESS-16).
- Acceptance: FOUND-18 in Vercel Preview on an isolated
  database; negative role/tenant/status matrix with zero
  cross-tenant access; paused or DRAFT Store invisible in
  pages, wishlist API, search and actions; audited status
  transitions; no Production change.
- Effort estimate: 13–22 person-days.

#### B. Publication channels and store management

- Tasks (6): ROAD-COMMERCE-02, 05, 06, 07, 09, 10.
- Partial: Domain host routing without verification;
  store pages; the Outlet directory is a design preview.
- Missing: StoreChannel, ProductPublication, domain
  ownership verification, server directory of
  participating shops, pilot center configuration
  (ADR-INDEX-024), canonical URLs without alias
  duplicates. The shared Outlet catalog
  (ROAD-COMMERCE-08) is in D.
- Acceptance: an unpublished product, paused Store or
  disabled channel disappears from all pages, APIs,
  wishlist, search and sitemap; an unverified domain is
  not routed; the directory lists only eligible shops.
- Effort estimate: 6–12 person-days.

#### D. Catalog and import

- Tasks (30): ROAD-DIGITAL-01 … 22; ROAD-COMMERCE-08,
  12, 13, 14, 15, 27; ROAD-BUSINESS-08, 22.
- Done or partial: DIGITAL-01 audit IMPLEMENTED;
  categories, brands, collections, product edit,
  localized text, compare-at type, in-store search and
  filters partial (TECH-01 … 08 limits).
- Missing: unique SKU per Store (TECH-11, TECH-12),
  ProductIdentifier, media upload, storage and rights
  (ADR-INDEX-021, MEDIA), PriceHistory and PriceEvidence,
  CSV/Excel import with dry run and idempotency, export,
  labels, CatalogProjection, shared Outlet catalog,
  server pagination beyond current limits, filters
  matching one variant, products workspace on desktop
  and mobile.
- Acceptance: 1,000-SKU synthetic import (dry run,
  commit, repeat without duplicates, rollback of own
  batch); duplicate SKU rejected by the database;
  filters and price match one available variant; one
  offer appears once in the shared catalog; §13 p95
  targets.
- Effort estimate: 24–42 person-days.

#### E. Inventory, reservations and POS integrations

- Tasks (33): ROAD-RETAIL-01 … 27;
  ROAD-PARTNER-ROAD-13; ROAD-BUSINESS-09, 10, 23, 24, 25.
- Done or partial: RETAIL-01 audit and RETAIL-15 exact
  release IMPLEMENTED; atomic online reservation and
  concurrent checkout tests partial.
- Missing: InventoryMovement ledger, unified operation
  service with idempotency, StockReservation with expiry
  and an independent recovery job (BR-048, BR-049,
  BR-058; today expiry depends only on the Stripe
  webhook), replacement of absolute admin stock writes
  (TECH-18), receipts, corrections, reconciliation,
  native POS, inventory authority per Location
  (ADR-INDEX-026), inventory and POS workspaces.
  PARTNER-ROAD-13 stays P1: only the adapter contract is
  prepared unless discovery selects a Connected Store.
- Acceptance: zero oversell in POS/web races; an expired
  reservation is released exactly once without any
  webhook; ledger sum equals balance; recovery after
  crash and timeout; stock not confirmed by its
  authority is never sold or reserved as available
  (ADR-INDEX-026, mandatory).
- Effort estimate: 26–46 person-days; each external vendor adapter
  5–15 person-days after discovery.

#### C. Universal Digital Store

- Tasks (19): ROAD-COMMERCE-01, 03, 04, 11, 16, 17, 18,
  19, 20, 21, 22, 23, 24, 25, 26, 28, 29;
  ROAD-BUSINESS-17, 18.
- Done or partial: COMMERCE-01 audit, 21 wishlist,
  23 account, 25 four languages IMPLEMENTED; storefront
  template, branding fields, product pages, store cart,
  SEO basics partial.
- Missing: variant-consistent display price (TECH-04),
  verified discount display (needs D: DIGITAL-11, 12),
  availability display (needs E), platform cart entry
  (ADR-INDEX-023), storefront and store settings under
  permissions.
- Acceptance: COMMERCE-29 in Preview after D and E;
  UI-QA and UX gates; seven widths × four languages ×
  three engines; real iPhone; the six AUTH BLOCKED items
  closed with evidence or explicitly limited by the
  owner.
- Effort estimate: 10–18 person-days.

#### G. Online orders, payments, delivery and returns

- Tasks (42): ROAD-ORDER-01 … 35; ROAD-PILOT-07, 21;
  ROAD-PARTNER-ROAD-08; ROAD-BUSINESS-11, 12, 13, 14.
- Done or partial: ORDER-01 audit, ORDER-07 duplicate
  prevention, ORDER-17 webhook authenticity IMPLEMENTED;
  secure order creation, snapshot, Stripe Checkout
  session, safe PENDING cancellation, order access token,
  guest checkout partial.
- Missing: Payment, PaymentAttempt, durable PaymentEvent
  ledger, late payment detection and reconciliation,
  full and partial refunds, returns, shipping zones and
  rates, status history, Test/Live separation evidence,
  confirmations, independent seller payment accounts,
  order, customer, return and finance workspaces.
- Acceptance: ORDER-35 in Preview; duplicate and
  reordered webhooks; late payment after expiry surfaced
  and reconciled; partial refund limits; zero double
  charges; live payments only after ADR-INDEX-025 and
  the tax review.
- Effort estimate: 27–46 person-days.

#### F. Demo Ready and first commercial pilot

F1 — Demo Ready (V0.5):

- Tasks (20): ROAD-BUSINESS-01 … 07, 15, 19, 20, 21,
  26 … 34.
- Done: BUSINESS-01 audit IMPLEMENTED.
- Acceptance: BUSINESS-34 Demo Ready in Preview with all
  07-roadmap.md §08 conditions, including Easy Shopping
  Test 5/5, monitoring (BUSINESS-29) and a backup and
  recovery drill (BUSINESS-30).
- Effort estimate: 20–35 person-days.

F2 — First commercial pilot (V1.0):

- Tasks (28): ROAD-PILOT-01 … 06, 08 … 20, 22 … 30.
- PILOT-02 … 06 run in parallel from now as owner
  activities; their acceptance is recorded here.
- Acceptance: the §09 V1.0 conditions: all thirty LAUNCH
  conditions, legally reviewed model, real payments
  verified, physical and online sales synchronized,
  reconciliation, recovery, thirty days of evidence,
  explicit owner approval.
- Effort estimate: 5–10 person-days for launch support plus
  partner time and thirty days of observation.

#### H. Partner and outlet center management

- Tasks (15): ROAD-PARTNER-ROAD-01 … 07, 09 … 12,
  21 … 24.
- Includes the multi-center extension of ADR-INDEX-024
  (separate ADR before implementation).
- Effort estimate: not available (§14).

#### I. Scaling

- Tasks (6): ROAD-PARTNER-ROAD-14, 15, 16, 18, 19, 20.
- Includes the 100,000-SKU load test, infrastructure
  cost monitoring, PWA stocktaking and notifications.
- Effort estimate: not available.

#### J. Advanced capabilities and new markets

- Tasks (1): ROAD-PARTNER-ROAD-17.
- P2 scope (multi-store checkout, AI, virtual fitting,
  RFID) and EU/UA markets have no roadmap tasks yet;
  each needs an ADR and new tasks before work.
- Effort estimate: not available.

### 28.4. Proposed options outside the mandatory path

Reserve & Collect pilot (ADR-INDEX-027, PROPOSED) and
OPEN-009 (PROPOSED). If both are accepted later, a
Reserve & Collect pilot could start after E is accepted,
using parts of ROAD-ORDER-08, 09, 23, 24, 25 and
ROAD-BUSINESS-11, 26, 29, 30. It would have no primary
tasks, would not close any ROAD-PILOT task and would need
its own launch approval, because 07-roadmap.md §11
requires Demo Ready before commercial onboarding. Until
then it is not planned.

### 28.5. Verification

| Package | Tasks |
|---|---:|
| A | 19 |
| B | 6 |
| C | 19 |
| D | 30 |
| E | 33 |
| F (F1 20, F2 28) | 48 |
| G | 42 |
| H | 15 |
| I | 6 |
| J | 1 |
| Total | 219 |

Checked by script on 2026-12-19: every register task has
exactly one primary package, no unknown or duplicated
identifier, and the dependency graph of §28.2 has no
cycle. Estimated effort for A–F: 131–231 person-days,
against 174–302 for Commercial Ready in §14; not a
calendar commitment.

## 29. OUT stage mapping to canonical tasks

OUT-* labels are working substeps, not task identifiers.

| Stage | Commit / state | Canonical tasks |
|---|---|---|
| OUT-1 Store status and kind | 3124251, migration 20261216195035; feature/outlet-foundation | ROAD-FOUND-04; ROAD-FOUND-05 (fields only) |
| OUT-2 AuditLog | 6f50d13, migration 20261217084517; OUT-2.4 not accepted | ROAD-FOUND-13 |
| OUT-2.3-R1 review remediation | within OUT-2 | ROAD-FOUND-13 |
| OUT-2.4 DEV migration and acceptance | paused; AR-OUT-2.4-1 PROPOSED | ROAD-FOUND-13; ROAD-FOUND-03 |
| OUT-UI-01 customer navigation, wishlist, account, header | ada17bb, f2e700d; published in 344397c | ROAD-COMMERCE-21, 23, 25, 26; ADR-INDEX-022 |
| AUTH stages 3.x | feature/customer-auth; published in 344397c | ROAD-ORDER-10, ROAD-COMMERCE-23, ROAD-FOUND-16 (partial); OPEN-003 |

OUT-2.5, OUT-2.6 and OUT-3 … OUT-11 are not defined in
this repository. New substeps name their canonical task
directly (for example "ROAD-FOUND-05, step 1").

## 30. Partner discovery questionnaire (PROPOSED)

For ROAD-PILOT-02 and ROAD-PILOT-03. Discovery with
potential partners runs in parallel from now (owner
decision 2026-12-19); its acceptance is recorded in F2.
A candidate center is a prospect only; no cooperation is assumed and no brand,
asset or catalog is used publicly without written
permission.

1. Shop profile: legal entity, independent or
   brand-operated, decision maker, languages, opening
   hours, staff at the counter.
2. Brand permissions: may the shop sell or reserve online
   through a third party; selective distribution limits;
   price and discount display rules.
3. POS and ERP: vendor, version, hosting, who
   administers it, available API or export, contract
   limits on integration, test environment.
4. Inventory: which system is the master; per-location
   stock; update frequency; known accuracy; how the last
   unit and in-shop holds are handled today.
5. Assortment: SKU count, share with GTIN/EAN, size
   systems, seasonal turnover, source of prices and
   reference prices, evidence for discounts.
6. Content: existing photographs and their rights, brand
   assets allowed, descriptions, translations.
7. Reserve & Collect operations: who confirms, response
   time, hold time, pickup point, payment methods,
   no-show handling.
8. Delivery and returns today: shipping, carrier, return
   and exchange policy, warranty handling.
9. Commercial terms: willingness to pay setup and
   monthly fees, pilot duration, success criteria.
10. Legal and tax: VAT registration, invoices and
    receipts, who is the seller of record, consumer
    information duties.
11. Support: contact channel, languages, response time.
12. Data: personal data shared with the platform and the
    center; retention.
13. Center level: role of the center, branding and data
    permissions, center rules on online sales.

## 31. Parallel work map (revised 2026-12-19)

Status: ACCEPTED principle (owner, 2026-12-19), subject to
the final joint architecture acceptance.

### 31.1. Lines and responsibility

| Line | Who | Responsible for |
|---|---|---|
| Outlet Core | Claude | Server core: prisma/**, migrations, src/proxy.ts, src/lib server modules (tenant, authorization, store-role-policy, audit-log*, inventory, orders, payments, cart, catalog queries, order-access, database guard), src/app/api/**, server actions, src/app/s/[site]/admin/** logic, integrations, database and e2e fixtures (e2e/support/**), server tests |
| Platform UX | Owner + ChatGPT | Architecture control, src/components/** except shared contracts, page markup of src/app/(platform)/** and storefront pages, mobile and tablet interface, globals.css, visual design, texts |
| Owner activities | Owner | Partner discovery, contracts, legal and tax review, photographs, acceptance on desktop and real iPhone |

ChatGPT has no repository access: its changes reach the
code only through the owner, with an explicit file list.

### 31.2. Shared contracts

Changed only after agreement, by one line at a time;
the changing line announces the file before editing:

- src/lib/i18n.ts, src/lib/i18n-platform.ts;
- ProductCard and other types exported by
  src/lib/catalog.ts;
- src/components/responsive-header.tsx,
  src/lib/storefront-tabs.ts,
  src/components/wishlist-cards.ts,
  src/components/account-screen.tsx;
- src/app/(platform)/[locale]/layout.tsx and storefront
  layouts;
- package.json and lock file.

### 31.3. Work per package

| Package | Outlet Core | Platform UX |
|---|---|---|
| A | Status enforcement, permissions, employees, audit, Control Center server, CI | Workspace shell, employee screens (BUSINESS-16) on Core contracts |
| B | Channels, publication, domain verification, directory query | Outlet directory and center page |
| D | SKU identity, import, media, prices, projection, search | Import and product screens, filters UI |
| E | Ledger, reservations, recovery, POS server, authority | POS and inventory screens |
| C | Server parts of settings, availability and discount data | Storefront template, product pages, settings screens, cart entry |
| G | Orders, payments, refunds, returns, shipping | Checkout, order, return and finance screens |
| F1 | Monitoring, recovery drill, P0 verification | Business Center sections, mobile workspace, Easy Shopping Test |
| F2 | Launch support, smoke test, reconciliation | Real-device acceptance, training material |

Interface work may start before its server package is
accepted (§28.2); it is accepted with that package.

### 31.4. Worktrees

| Worktree | Branch | Line |
|---|---|---|
| /Users/andrei/Desktop/the_stores | feature/outlet-foundation | Outlet Core |
| A new worktree, created when UX work starts | a UX branch from main | Platform UX |
| /Users/andrei/Desktop/the_stores_integration | integration branch | Integration only |
| /Users/andrei/Desktop/the_stores_docs | docs/outlet-architecture-v1 | Architecture documentation |

Until the Platform UX worktree exists, the owner's interface
edits are not mixed with Core edits in the same tree.

### 31.5. Integration order

1. The line finishes one approved substep in its own
   worktree with its tests.
2. Contract first: when a package changes a shared
   contract, Core lands the contract and its tests, then
   UX consumes it.
3. Both lines merge into a fresh integration branch in
   its own folder; full diff and migration review.
4. Isolated database (never DEV or Production data),
   Vercel Preview with its own database and variables.
5. Acceptance matrix: Chromium, Firefox, WebKit;
   320–1920 px; DE, FR, IT, EN; desktop and real iPhone
   Safari; keyboard; applicable UI-QA, UX, SEC-REQ,
   INV-QA, ORD-QA.
6. Owner acceptance, then publication to
   thestores.vercel.app only with explicit permission;
   migrations per environment only with separate
   permission.

Rules: no stash, reset or overwrite of another line's
changes; no mass formatting; no parallel database
changes; no unfinished functionality enabled without its
server package.
