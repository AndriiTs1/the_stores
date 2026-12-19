# THE STORES Outlet — Quality Standards

Approved design requirements; implementation and test evidence pending.

## 01. Purpose and scope

Outlet only: Marketplace, Storefront, Business Center, Mobile Workspace, Native POS, Platform Control Center and shared commerce services. Preserve New, Second Story and existing Virtual Styling. Independent Stores retain ownership of their data and commercial operations. Public publication grants no private access. P0 demonstration, P1 commercial extensions, P2 advanced capabilities; each activated feature must pass applicable gates. Commercial readiness requires separate approval.

## 02. Existing quality baseline

Stage 7.1 static audit identified 17 source and 13 E2E test files in inspected directories, not an exhaustive repository inventory. No tests or coverage measured. Existing strict TypeScript, ESLint, Vitest, Playwright, Prisma validation/generation and Next.js build. No CI workflow found in inspected location. Mocked tests do not prove PostgreSQL concurrency or tenant isolation. Historical results are not current evidence. Preserve fixtures; BR036 does not require comparative prices for every Outlet product.

## 03. Quality gaps

Identified verification work, not confirmed vulnerabilities.

| ID | Acceptance requirement |
|---|---|
| QA-001 | Real PostgreSQL tenant isolation |
| QA-002 | Concurrent last-unit reservation |
| QA-003 | Idempotency and conflicting payload rejection |
| QA-004 | Atomic rollback and recovery |
| QA-005 | Complete inventory movement history |
| QA-006 | Independent expired reservation recovery |
| QA-007 | Repeated, invalid and forged payment events |
| QA-008 | Full, partial and concurrent refunds |
| QA-009 | Import isolation and spreadsheet security |
| QA-010 | Media security |
| QA-011 | Employee permissions |
| QA-012 | Purchase and POS E2E |
| QA-013 | Continuous integration gates |
| QA-014 | Performance and scalability measurements |
| QA-015 | Backup and disaster recovery |

## 04. Engineering standards

Use existing conventions and shared authoritative services; no temporary bypasses or premature distributed architecture.

| ID | Acceptance requirement |
|---|---|
| CODE-01 | Strict TypeScript |
| CODE-02 | Zero TypeScript errors |
| CODE-03 | Zero ESLint errors and warnings |
| CODE-04 | No unjustified any or unsafe assertions |
| CODE-05 | No validation, authorization or test bypasses |
| CODE-06 | Server validation of untrusted inputs |
| CODE-07 | Shared authoritative commerce rules |
| CODE-08 | Store ownership checks |
| CODE-09 | Permission check for each protected operation |
| CODE-10 | Transactions for dependent commercial changes |
| CODE-11 | Consistent actionable errors |
| CODE-12 | Integer monetary minor units |
| CODE-13 | No exposed secrets |
| CODE-14 | Tests for each applicable new business rule |
| CODE-15 | Regression tests for fixes |
| CODE-16 | Controlled dependency changes |
| CODE-17 | DE, FR, IT, EN support |
| CODE-18 | Reusable accessible UI |
| CODE-19 | Document architecture decisions |
| CODE-20 | Read installed Next.js documentation before framework changes |

## 05. Testing strategy and coverage

Static, unit, real isolated PostgreSQL integration and E2E tests; additionally security, load, accessibility, manual devices, usability and restoration exercises. Core line coverage >=90%, branch >=85%, application line >=80%; all mandatory and critical scenarios pass. Define scope before measuring; no unjustified exclusions. Coverage is not proof of correctness. Vitest and Playwright retained; GitHub Actions planned; k6 and axe-core candidates. No installation authorized.

## 06. Security architecture

Better Auth; authentication, permissions, tenant isolation, DB integrity, API, payments, media, privacy, audit and recovery. Platform roles distinct from Store roles. OWNER controls ownership and payment settings; MANAGER delegated permissions; STAFF assigned operations and locations only. Protect last owner and prevent escalation. SEC-REQ is distinct from existing SEC risk identifiers.

| ID | Acceptance requirement |
|---|---|
| SEC-REQ-001 | Approved authentication |
| SEC-REQ-002 | Protected sessions |
| SEC-REQ-003 | Trusted server Store context |
| SEC-REQ-004 | Scoped protected reads and writes |
| SEC-REQ-005 | Explicit operation permissions |
| SEC-REQ-006 | Prevent privilege escalation |
| SEC-REQ-007 | Protect last owner |
| SEC-REQ-008 | Enforce access revocation |
| SEC-REQ-009 | Validate untrusted data |
| SEC-REQ-010 | Prevent SQL injection |
| SEC-REQ-011 | Prevent XSS |
| SEC-REQ-012 | CSRF protection |
| SEC-REQ-013 | Prevent IDOR and BOLA |
| SEC-REQ-014 | Rate limits |
| SEC-REQ-015 | Protect secrets |
| SEC-REQ-016 | Verify webhook authenticity |
| SEC-REQ-017 | Prevent replay and duplicate effects |
| SEC-REQ-018 | Validate and isolate uploads |
| SEC-REQ-019 | Prevent SSRF |
| SEC-REQ-020 | Minimize personal data |
| SEC-REQ-021 | Safe logs |
| SEC-REQ-022 | Review vulnerabilities and dependencies |
| SEC-REQ-023 | Separate Test and Production |
| SEC-REQ-024 | Secure restoration |
| SEC-REQ-025 | Strong privileged authentication |

## 07. Tenant isolation

Use at least three independent Stores in real isolated integration tests; public discovery is not private resource access.

| ID | Acceptance requirement |
|---|---|
| ISO-01 | Deny foreign order access |
| ISO-02 | Deny foreign product edits |
| ISO-03 | Deny foreign price edits |
| ISO-04 | Deny foreign stock operations |
| ISO-05 | Deny foreign customer access |
| ISO-06 | Deny foreign financial access |
| ISO-07 | Deny foreign refunds |
| ISO-08 | Deny foreign exports |
| ISO-09 | Deny foreign employee management |
| ISO-10 | Deny foreign private media access |
| ISO-11 | Reject spoofed Store IDs |
| ISO-12 | Prevent self-escalation |
| ISO-13 | Reject revoked access |
| ISO-14 | Prevent private product publication |
| ISO-15 | Allow eligible public product discovery |
| ISO-16 | Allow legitimate purchase of eligible public products |

## 08. Privacy and compliance

Review Swiss FADP and applicable GDPR, retention, deletion, correction, export, consent, processors, international transfers, financial records, backups, comparative prices, consumer rights, shipping and returns. Never store full card numbers or CVV. Future avatar/body data needs separate consent, privacy and security review. OWASP ASVS and Top 10 versions selected at implementation. Not legal certification.

## 09. Inventory and reservation acceptance

Physical = available + temporary reserved + committed + unavailable. Inbound and in-transit separate. Shared authoritative inventory service for all channels. Atomic movement journal; original location allocations; no ordinary expiry of confirmed commitments. Resolve payment/session state before releasing stock; reconcile late payments. Real PostgreSQL independent connections and coordinated requests. Same idempotency key and payload gives one effect; conflicting payload rejected. Periodic external POS sync cannot guarantee no double sales. 100 requests for one unit: one success; 100 identical retries: one effect; 100 one-unit requests for 50 units: 50 successes under healthy environment and bounded retries. Zero negative stock, unauthorized effects or duplicates; complete ledger and rollback.

| ID | Acceptance requirement |
|---|---|
| INV-QA-01 | Stock receipt and movement |
| INV-QA-02 | Duplicate receipt |
| INV-QA-03 | Storefront reservation |
| INV-QA-04 | POS reservation |
| INV-QA-05 | Marketplace sale |
| INV-QA-06 | Last-unit competition |
| INV-QA-07 | 100 concurrent requests |
| INV-QA-08 | 100 identical retries |
| INV-QA-09 | Reject negative stock |
| INV-QA-10 | Reject zero or negative quantity |
| INV-QA-11 | Cancellation |
| INV-QA-12 | Expiry |
| INV-QA-13 | Independent expiry recovery |
| INV-QA-14 | Confirm commitment |
| INV-QA-15 | Failed payment |
| INV-QA-16 | Late payment |
| INV-QA-17 | Duplicate payment event |
| INV-QA-18 | Picking |
| INV-QA-19 | Physical handover |
| INV-QA-20 | Duplicate handover |
| INV-QA-21 | Inspected sellable return |
| INV-QA-22 | Damaged return unavailable |
| INV-QA-23 | Authorized correction with reason |
| INV-QA-24 | Reject unauthorized correction |
| INV-QA-25 | Multi-location allocation |
| INV-QA-26 | Release original locations |
| INV-QA-27 | Atomic rollback |
| INV-QA-28 | Cross-Store rejection |
| INV-QA-29 | Ledger reconciliation |
| INV-QA-30 | Connection-loss recovery |

## 10. Orders, payments and refunds

Independent Order, Payment, Fulfillment, Delivery, Return and Refund states. Verified provider events only; integer minor units and immutable price, currency, tax and shipping snapshots. Verify provider/account/Store/order/payment ID/amount/currency/signature. Resolve payment before releasing stock. Refund cap includes in-flight commitments. Goods inspection separate from financial refunds. Gross receipts, refunds, fees and payouts distinct; net receipts are not profit. Stripe Test for P0 demo; real payments separately approved. Zero duplicate effects, unauthorized refunds, simulated commercial payments or incorrect accepted calculations; complete event accounting. Exact transitions, TTL, late payment and refund allocation pending.

| ID | Acceptance requirement |
|---|---|
| ORD-QA-01 | Create order |
| ORD-QA-02 | Duplicate order creation |
| ORD-QA-03 | Guest checkout |
| ORD-QA-04 | Registered checkout |
| ORD-QA-05 | Price change |
| ORD-QA-06 | Stock change |
| ORD-QA-07 | Reject price tampering |
| ORD-QA-08 | Server shipping cost |
| ORD-QA-09 | Historical price and tax |
| ORD-QA-10 | Buyer order access |
| ORD-QA-11 | Stripe Test success |
| ORD-QA-12 | Declined payment |
| ORD-QA-13 | Interrupted payment |
| ORD-QA-14 | Duplicate payment session |
| ORD-QA-15 | Duplicate payment event |
| ORD-QA-16 | Forged signature |
| ORD-QA-17 | Amount mismatch |
| ORD-QA-18 | Currency mismatch |
| ORD-QA-19 | Store/account mismatch |
| ORD-QA-20 | Payment identifier mismatch |
| ORD-QA-21 | Late payment |
| ORD-QA-22 | Out-of-order events |
| ORD-QA-23 | Provider outage |
| ORD-QA-24 | Failure after payment |
| ORD-QA-25 | No simulated Production payment |
| ORD-QA-26 | Cancel unpaid order |
| ORD-QA-27 | Controlled paid cancellation |
| ORD-QA-28 | Invalid state transition |
| ORD-QA-29 | Picking |
| ORD-QA-30 | Handover |
| ORD-QA-31 | Full goods return |
| ORD-QA-32 | Partial goods return |
| ORD-QA-33 | Damaged goods return |
| ORD-QA-34 | Full refund |
| ORD-QA-35 | Partial refund |
| ORD-QA-36 | Duplicate refund |
| ORD-QA-37 | Refund cap |
| ORD-QA-38 | Concurrent refunds |
| ORD-QA-39 | Provider refund failure |
| ORD-QA-40 | Financial reconciliation and recovery |

## 11. Interface quality and accessibility

Preserve design system. Widths 360, 390, 768, 1024, 1280, 1440, 1920 CSS px; 200% text zoom and applicable 320px reflow. Storefront body 16–18px, primary buttons 48–56px, preferred touch 44x44px, normal text contrast 4.5:1. No unintended page horizontal scroll; local tables only where justified. Visible focus, labels, accessible dialogs/errors, guest checkout and transparent total. WCAG 2.2 AA; automated and manual verification.

| ID | Acceptance requirement |
|---|---|
| UI-QA-01 | Home |
| UI-QA-02 | Categories |
| UI-QA-03 | Search |
| UI-QA-04 | Size filter |
| UI-QA-05 | Color filter |
| UI-QA-06 | Price filter |
| UI-QA-07 | Sorting |
| UI-QA-08 | Valid discounts |
| UI-QA-09 | Seller identity |
| UI-QA-10 | Authorized publication |
| UI-QA-11 | Photo zoom |
| UI-QA-12 | Valid size/color combination |
| UI-QA-13 | Availability |
| UI-QA-14 | Wishlist |
| UI-QA-15 | Add to cart |
| UI-QA-16 | Quantity change |
| UI-QA-17 | Remove item |
| UI-QA-18 | Guest checkout |
| UI-QA-19 | Available delivery method |
| UI-QA-20 | Final cost |
| UI-QA-21 | Checkout errors |
| UI-QA-22 | Confirmation |
| UI-QA-23 | Interrupted payment recovery |
| UI-QA-24 | Order history and status |
| UI-QA-25 | Return procedure |
| UI-QA-26 | Business overview |
| UI-QA-27 | Search and edit product |
| UI-QA-28 | Create product |
| UI-QA-29 | Upload photos |
| UI-QA-30 | Import preview |
| UI-QA-31 | Print labels |
| UI-QA-32 | Authorized inventory operations |
| UI-QA-33 | Picking |
| UI-QA-34 | Native POS |
| UI-QA-35 | Employee access management |
| UI-QA-36 | Seven responsive widths |
| UI-QA-37 | Four languages |
| UI-QA-38 | Keyboard navigation |
| UI-QA-39 | Assistive technology |
| UI-QA-40 | Regression of existing directions |

## 12. Localization and browser compatibility

DE, FR, IT, EN throughout applicable flows; long translations, fallback, CHF, dates, errors. P1 notifications tested when implemented. Chrome macOS/Windows/Android; Safari macOS/iOS/iPadOS; Edge Windows; Firefox macOS/Windows. Playwright Chromium/WebKit/Firefox plus real devices; VoiceOver and NVDA where applicable.

## 13. Easy Shopping Test

Five participants including 65+ and inexperienced users. Seven tasks: find product, select size/color, add to cart, verify total, enter delivery data, complete test purchase, find order. Target 5/5 completing all seven without developer help. Test data/payments only. Record difficulties and retest. Small usability exercise, not statistical proof. Preserve EASY and TEST requirements.

## 14. Performance and scalability

Next.js/Vercel, Neon PostgreSQL/Prisma, R2/CDN and shared services. Indexed queries, server filtering/sorting, stable pagination, bounded imports, optimized images, PostgreSQL FTS P0, pg_trgm P1, derived catalog projection. No Redis, microservices or external search without measured need. Cache public data with tenant/locale/publication/price context; authoritative stock, checkout, payments and permissions never rely on stale cache. LCP p75 <=2.5s, INP p75 <=200ms, CLS p75 <=0.1, catalog server p95 <=300ms, search p95 <=500ms, identifier lookup <1s. Define region, device, network, cache, dataset, request mix and error budget before testing. Targets not measured.

| ID | Acceptance requirement |
|---|---|
| PERF-01 | Home loading |
| PERF-02 | Catalog loading |
| PERF-03 | Name search |
| PERF-04 | SKU/barcode lookup |
| PERF-05 | Combined filters |
| PERF-06 | Server pagination |
| PERF-07 | Large assortment sorting |
| PERF-08 | Image delivery |
| PERF-09 | Slow network |
| PERF-10 | Mobile performance |
| PERF-11 | Add to cart |
| PERF-12 | Order creation |
| PERF-13 | Concurrent reservations |
| PERF-14 | Simultaneous POS and online sales |
| PERF-15 | Import 1000 SKU |
| PERF-16 | Catalog 100000 SKU |
| PERF-17 | Independent Store workloads |
| PERF-18 | PostgreSQL connections |
| PERF-19 | Recovery after spike |
| PERF-20 | Cache freshness and invalidation |

## 15. Load testing and capacity planning

Pilot: 1 Store/1000 SKU/20 virtual users/30 min; growth: 10/10000/100/60 min; scale: 100/100000/500/120 min. Each includes 100 last-unit concurrent requests. Future 1000 Stores/1 million SKU test before expansion. Isolated environments only. Measure percentiles, throughput, errors, connections, resources, recovery; define RPS and cold/warm profiles before tests. Illustrative media: two SKU/model, four photos/model, 2.5 MB/original, 5 GB/store, 500 GB/100 Stores, 5 TB/1000 Stores; derivatives and backups additional. Actual costs and provider limits unverified.

## 16. Monitoring and incident management

P0 essential monitoring; P1 expanded System Health. Monitor availability, errors, latency, DB connections/queries, stock discrepancies, reservations, orders, payments, refunds, media, integrations, security, backups and costs. Store-scoped views; privileged platform overview. SEV-1 immediate alert, SEV-2 within 5 min, SEV-3 within 30 min after detection, SEV-4 log. No guaranteed resolution or 24h staffing. Detect, notify, contain, diagnose, recover, verify integrity, resume with authorization, analyze. Sentry, Vercel Cron and independent uptime monitoring candidates.

## 17. Backup and disaster recovery

Protect DB, media, code, configuration and audit. Git is not DB backup; R2 not independent media backup. Protected storage and tested restores. Targets: monthly availability 99.9% (43.2 min/30 days), DB RPO <=5 min, critical RTO <=60 min, media RPO <=24h, media RTO <=4h, daily backup retention 30 days, daily verification, restore before launch and monthly, financial reconciliation at least daily. RTO and SLO distinct. Verify provider plans. Restore isolated first; verify tenant, ledger, allocations, orders and payments; reconcile provider events after recovery point; prevent duplicate charges/refunds/movements; authorize resumption. App rollback not DB rollback.

| ID | Acceptance requirement |
|---|---|
| OPS-01 | Detect app outage |
| OPS-02 | Detect DB outage |
| OPS-03 | Detect server errors |
| OPS-04 | Detect slow queries |
| OPS-05 | Monitor DB connections |
| OPS-06 | Detect stock discrepancies |
| OPS-07 | Detect expired reservations |
| OPS-08 | Detect stalled orders |
| OPS-09 | Detect unprocessed payments |
| OPS-10 | Detect financial discrepancies |
| OPS-11 | Detect failed refunds |
| OPS-12 | Recover payment failure |
| OPS-13 | Recover transaction failure |
| OPS-14 | Safe event replay |
| OPS-15 | Recover interrupted import |
| OPS-16 | Detect unavailable media |
| OPS-17 | Restore deleted image |
| OPS-18 | Create DB backup |
| OPS-19 | Restore DB backup |
| OPS-20 | Verify restored integrity |
| OPS-21 | Financial reconciliation after restore |
| OPS-22 | Restored tenant isolation |
| OPS-23 | Notify responsible administrator |
| OPS-24 | Protect logs and personal data |
| OPS-25 | Controlled app rollback |

## 18. Environment isolation

Local DEV, Isolated Test DB, Neon DEV, Vercel Preview, Production. Verify actual configuration. Separate credentials, payment and media resources. No destructive seeds, load tests, experimental migrations or uncontrolled real customer data in Production. Preserve seed guard. Build authorizes no migrations. Explicit separate approval for Production deployment and migrations.

## 19. Release quality gates

RELEASE-01–19 pre-publication; RELEASE-20 post-publication. Applicable checks pass; justified non-applicability documented and reviewed. No critical test waiver.

| ID | Acceptance requirement |
|---|---|
| RELEASE-01 | Authorized Git status and diff |
| RELEASE-02 | Prisma validate |
| RELEASE-03 | Prisma generate |
| RELEASE-04 | TypeScript zero errors |
| RELEASE-05 | ESLint zero errors/warnings |
| RELEASE-06 | Vitest pass |
| RELEASE-07 | Real DB integration tests |
| RELEASE-08 | Tenant isolation |
| RELEASE-09 | Concurrency and idempotency |
| RELEASE-10 | No blocking security findings |
| RELEASE-11 | Next.js build |
| RELEASE-12 | Playwright pass |
| RELEASE-13 | Accessibility acceptance |
| RELEASE-14 | Performance acceptance |
| RELEASE-15 | Vercel Preview verification |
| RELEASE-16 | Existing direction regression |
| RELEASE-17 | Backup and recovery readiness |
| RELEASE-18 | Migration safety |
| RELEASE-19 | Explicit release approval |
| RELEASE-20 | Authorized Production smoke tests |

## 20. Migration safety

Expand–Migrate–Validate–Switch–Contract. Add compatible structures; repeatable controlled transfer; verify completeness, ownership, balances and history; switch after acceptance; contract only with separate approval and rollback compatibility review. Inspect SQL, isolated testing, preserve products/orders/users and New/Second Story, backups, recovery plan, separate Production migration approval. Vercel rollback does not reverse DB changes.

## 21. Commercial readiness

Demo Ready: complete test Store, test customers/products, Stripe Test and returns. Commercial Ready: real authorized Store, verified infrastructure, legal/payment/operational approval. Partner Ready: repeatable independent onboarding without code duplication, own branding, domain, inventory, staff and approved independent payment model. Approve independent payment model before second commercial Store. Demo does not authorize real payments. Amended 2026-12-19 by ADR-INDEX-025: before the first real online sale of an independent seller.

| ID | Acceptance requirement |
|---|---|
| LAUNCH-01 | Store isolation |
| LAUNCH-02 | Secure authentication |
| LAUNCH-03 | Employee permissions |
| LAUNCH-04 | Critical audit history |
| LAUNCH-05 | Personal data protection |
| LAUNCH-06 | Product create/edit |
| LAUNCH-07 | Excel/CSV import |
| LAUNCH-08 | SKU/barcode/QR |
| LAUNCH-09 | Label printing |
| LAUNCH-10 | Photos and publication |
| LAUNCH-11 | Shared Inventory Engine |
| LAUNCH-12 | Receipt and stock accounting |
| LAUNCH-13 | Reservation lifecycle |
| LAUNCH-14 | Native POS |
| LAUNCH-15 | Double-sale prevention under synchronous shared control |
| LAUNCH-16 | Individual Storefront |
| LAUNCH-17 | Outlet Marketplace |
| LAUNCH-18 | Search and filters |
| LAUNCH-19 | Cart and checkout |
| LAUNCH-20 | Four languages and responsive UI |
| LAUNCH-21 | Approved commercial payments |
| LAUNCH-22 | Order processing |
| LAUNCH-23 | Full and partial refunds |
| LAUNCH-24 | Financial reconciliation |
| LAUNCH-25 | Business Center and Mobile Workspace |
| LAUNCH-26 | Mandatory tests |
| LAUNCH-27 | Performance acceptance |
| LAUNCH-28 | Backup and restoration |
| LAUNCH-29 | Legal and commercial readiness |
| LAUNCH-30 | Explicit Production authorization |

## 22. Partner onboarding acceptance

Each commercial Store independently verified; preserve existing READY onboarding requirements.

| ID | Acceptance requirement |
|---|---|
| PARTNER-01 | Legal and commercial information |
| PARTNER-02 | Isolated Store |
| PARTNER-03 | Authorized owner |
| PARTNER-04 | Employees and permissions |
| PARTNER-05 | Branding |
| PARTNER-06 | Storefront address and domain if used |
| PARTNER-07 | Physical locations |
| PARTNER-08 | Assortment import |
| PARTNER-09 | Actual stock |
| PARTNER-10 | Prices and comparative evidence |
| PARTNER-11 | Authorized payments |
| PARTNER-12 | Delivery and returns |
| PARTNER-13 | Test online purchase |
| PARTNER-14 | Test POS sale |
| PARTNER-15 | Approved Marketplace publication |
| PARTNER-16 | Explicit Store launch approval |

## 23. Priority boundaries and final acceptance

P0 core security, product/inventory, native POS, online commerce, Stripe Test, basic domestic shipping, controlled returns/refunds, derived tasks, essential monitoring and recovery. P1 external POS, independent payments as required, pickup/local/international shipping, automated notifications, expanded dashboards, outbox, analytics. P2 multi-Store checkout/distribution, advanced Marketplace, avatar fitting, AI, justified infrastructure scaling. BR097 and BR098 remain P1; basic domestic shipping and derived status P0. Critical reserve recovery/payment journal/reconciliation independent of P1. All applicable P0 scenarios pass before Demo Ready; commercial payment/legal approval separately. No unverified capability activation. Accurate fit claims require validated body and garment data. Preserve existing New, Second Story, Virtual Styling. Pending: locking/retries, TTL/late payment, transitions/refund allocation, coverage config, load environment/mix, provider limits/cost/recovery, monitoring selection, legal/commercial approval, independent payment architecture. No Production change is authorized.

## 24. Traceability and evidence

Supplements README.md and 01-architecture.md through 05-integrations.md. Preserve all existing business, risk, UX and integration identifiers. SEC-REQ does not replace SEC risks. Link each requirement to work item, test, environment, result, evidence, reviewer and release decision. Documentation approval is not test execution.

### Quality register — exact composition (verified 2026-12-19)

The 297 quality identifiers are the twelve registers of
this document. Ranges are expanded; no gaps were found.

| Register | Identifiers | Count | Section |
|---|---|---:|---|
| QA | QA-001 … QA-015 | 15 | 03 |
| CODE | CODE-01 … CODE-20 | 20 | 04 |
| SEC-REQ | SEC-REQ-001 … SEC-REQ-025 | 25 | 06 |
| ISO | ISO-01 … ISO-16 | 16 | 07 |
| INV-QA | INV-QA-01 … INV-QA-30 | 30 | 09 |
| ORD-QA | ORD-QA-01 … ORD-QA-40 | 40 | 10 |
| UI-QA | UI-QA-01 … UI-QA-40 | 40 | 11 |
| PERF | PERF-01 … PERF-20 | 20 | 14 |
| OPS | OPS-01 … OPS-25 | 25 | 16–17 |
| RELEASE | RELEASE-01 … RELEASE-20 | 20 | 19 |
| LAUNCH | LAUNCH-01 … LAUNCH-30 | 30 | 21 |
| PARTNER | PARTNER-01 … PARTNER-16 | 16 | 22 |
| Total | | 297 | |

Separate registers in other documents are binding in
their own scope and are not part of the 297:

| Register | Count | Document |
|---|---:|---|
| UX | 60 | 04-user-experience.md |
| UX-EXT | 30 | 04-user-experience.md |
| EASY | 15 | 04-user-experience.md |
| TEST | 7 | 04-user-experience.md |
| QG | 18 | 04-user-experience.md |
| READY | 14 | 04-user-experience.md |
| INT-QG | 20 | 05-integrations.md |
| SYNC | 15 | 05-integrations.md |
| MEDIA | 12 | 05-integrations.md |
| PAY | 22 | 02-business-rules.md |
| INV | 12 | 02-business-rules.md |
| TECH | 20 | 10-discovery-architecture.md |

The figure 309 in the review of 2026-12-19 was a counting
error (compound prefixes such as INV-QA and ORD-QA were
split); 297 is correct. Identifiers are unchanged.
