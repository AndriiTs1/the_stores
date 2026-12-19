# THE STORES — Outlet Integrations

Status: approved architecture and implementation requirements.
Scope: Outlet only.
Baseline date: 2026-12-11.

This document does not authorize production deployment,
database migration, external subscriptions or live payments.

## 01. Integration objectives and principles

THE STORES provides one reusable commerce platform
for independent Outlet stores.

Each store has its own commercial identity, products,
inventory, employees, customers and orders.

Eligible products may also appear in the shared
THE STORES Outlet Marketplace.

All channels use the same authoritative commerce core.

Integration principles:

- One source of truth for inventory.
- One source of truth for commercial prices.
- Tenant isolation.
- Server-side authorization.
- Explicit integration contracts.
- Idempotent processing.
- Auditable business operations.
- Controlled failure recovery.
- Provider independence where practical.
- No unnecessary infrastructure complexity.
- No duplicated store applications.
- No unverified commercial promises.
- Preserve existing NEW and PRELOVED functionality.
- Preserve existing Virtual Styling functionality.
- Support German, French, Italian and English.
- CHF is the pilot order currency.

Priority definitions:

- P0: first complete Swiss pilot.
- P1: expanded commercial integrations.
- P2: advanced platform development.

Commercial activation requires separate readiness approval.

## 02. Existing integration audit

Existing application components include:

- Next.js application on Vercel.
- Neon PostgreSQL.
- Prisma.
- Better Auth.
- Stripe Checkout.
- Stripe webhook endpoint.
- Store-specific cart.
- Inventory reservation functions.
- Product image references.
- Store-specific fixed shipping configuration.
- Local demonstration payment mode.

The static audit identified the following gaps:

- No complete native POS workflow.
- No confirmed external POS integration.
- No dedicated barcode identifier management.
- No complete label printing workflow.
- No complete CSV or Excel import workflow.
- No confirmed managed product media storage.
- No confirmed automated notification infrastructure.
- No confirmed carrier API integration.
- No independent inventory reservation ledger.
- No complete integration event processing infrastructure.
- No configurable international shipping zones.

These are static audit findings.

They do not establish actual remote environment settings
or prove that every possible integration is absent.

Existing payment, inventory and authorization risks
remain governed by the business rules and data model.

No external service was connected during this audit.

## 03. Shared integration architecture

Architecture layers:

1. Storefront and Marketplace.
2. Business Center.
3. Mobile Workspace.
4. Native POS.
5. Shared commerce services.
6. Authoritative PostgreSQL data.
7. Integration adapters.
8. External providers.
9. Monitoring and reconciliation.

All protected operations must resolve Store identity
and validate the current user's permissions.

External adapters must not bypass commerce services.

Proposed logical adapter boundaries:

- PaymentProviderAdapter.
- POSIntegrationAdapter.
- MediaStorageAdapter.
- ShippingProviderAdapter.
- NotificationProviderAdapter.
- ProductImportAdapter.

These are conceptual boundaries, not existing interfaces.

Adapter contracts must define:

- Tenant context.
- Input validation.
- Idempotency behavior.
- Timeout handling.
- Retry policy.
- Error classification.
- External identifier mapping.
- Audit requirements.
- Test and Live separation.

Do not introduce microservices, Kafka or Redis
without a demonstrated operational requirement.

## 04. Native THE STORES POS

Priority: P0.

The native POS is the first controlled in-store
sales workflow for the pilot.

Capabilities:

- Search by product name.
- Search by SKU.
- Manual barcode identifier entry.
- Select the correct product variant.
- Display authoritative available stock.
- Display current authorized prices.
- Build a sales transaction.
- Confirm the actual payment method and outcome.
- Commit the corresponding stock operation.
- Record employee and location.
- Display sales history.
- Process authorized returns.

Cash recording must represent a real confirmed
cash transaction in commercial operation.

A manual payment confirmation must never simulate
an online provider payment.

All financial and stock changes require
the appropriate permissions.

The POS must use the same inventory service
as the Storefront and Marketplace.

No independent stock counter is permitted.

Inventory remains governed by:

physical = available + temporary reserved
+ committed + unavailable.

Inbound stock is accounted for separately.

Physical stock deduction occurs at confirmed
handover according to the approved inventory rules.

Payment failure must not silently consume stock.

Unverified offline sales are not supported.

Pilot POS acceptance targets:

- 100 concurrent attempts for one remaining unit:
  exactly one successful reservation.
- 100 retries with the same operation identity:
  one logical stock operation.
- No negative inventory.
- No unexplained stock movements.
- No unauthorized cross-store operations.

Swiss cash, receipt, accounting and commercial
requirements must be verified before live operation.

Cash drawer management and expanded shift
reconciliation require further specification.

## 05. External POS integrations

Priority: P1.

Three operating modes are supported conceptually.

### Mode A — Native POS

THE STORES controls both sale authorization
and inventory availability.

### Mode B — Synchronous external POS

The external POS requests an authoritative stock
reservation before finalizing a sale.

Required capabilities:

- Secure API authentication.
- Store and location mapping.
- Product variant mapping.
- Synchronous availability validation.
- Idempotent sale confirmation.
- Cancellation and return handling.
- Transaction reconciliation.

Double-sale prevention requires all participating
channels to respect the same authoritative stock
reservation protocol.

### Mode C — Periodic external synchronization

The external POS exports or transmits stock
and sales information periodically.

This mode cannot guarantee zero double sales.

The integration must expose synchronization age,
conflicts and unresolved discrepancies.

Commercial policy must determine whether
affected products remain available online.

ExternalStockMapping and IntegrationEvent
support future integration contracts.

No external POS vendor is selected.

Each vendor requires separate technical,
commercial and operational validation.

## 06. Product identifiers and digitalization

Priority: P0 unless specified otherwise.

Each product variant has a permanent internal ID.

SKU is unique within its Store.

Existing valid GTIN, EAN and UPC identifiers
should be reused.

Multiple identifiers may refer to one variant.

An identical manufacturer GTIN may legitimately
exist in multiple independent stores.

Identifier resolution must always use Store context.

Supported conceptual identifier types:

- SKU.
- GTIN.
- EAN.
- UPC.
- INTERNAL_BARCODE.
- INTERNAL_QR.

Internal identifiers must not be presented
as official manufacturer-issued GTINs.

No mandatory relabeling of valid existing goods.

QR codes must not expose personal data,
credentials or privileged access tokens.

Product identifiers must be validated
before activation.

Duplicate and ambiguous mappings must be rejected
or resolved by an authorized employee.

Optional individual item serialization: P1.

Mobile camera scanning: P1.

External scanner workflows: P1.

AI-assisted product digitalization: P2.

RFID: P2.

Relevant rules:

BR-001, BR-002, BR-003, BR-004, BR-005,
BR-006, BR-007, BR-019, BR-022,
BR-024 and BR-025.

## 07. Equipment and scanner support

The pilot must work using ordinary browser-capable
computers, tablets and smartphones.

No proprietary hardware is mandatory for P0.

P0 capabilities:

- Manual identifier entry.
- Product lookup.
- PDF label generation.
- Browser or system print dialog.
- Smartphone product photography.

P1 equipment candidates:

- USB HID barcode scanners.
- Bluetooth HID barcode scanners.
- Smartphone camera scanning.
- Two-dimensional barcode scanners.
- Thermal label printers.
- Compatible payment terminals.

P2 equipment candidates:

- RFID readers.
- Advanced automated identification systems.

Prefer standard operating-system interfaces.

Do not develop custom hardware drivers
without a confirmed requirement.

Equipment validation must cover:

- EAN and UPC.
- Code 128.
- QR.
- Correct product variant selection.
- Intentional repeated scans.
- Accidental duplicate scan handling.
- Device disconnection.
- Network failure.
- macOS.
- Windows.
- iOS.
- Android.

Indicative equipment budget scenarios:

- START: CHF 0–150.
- BUSINESS: CHF 150–500.
- PRO: CHF 500–1500.

These are planning estimates, not verified quotes.

No hardware purchase is authorized.

## 08. Product label printing

Priority: P0.

The label workflow must support:

- Individual product labels.
- Multiple labels for a selected variant.
- Batch label generation.
- Store-specific branding.
- Product name.
- SKU.
- Size and color where applicable.
- Authorized selling price where required.
- Machine-readable identifier.
- Human-readable identifier.

Proposed label formats:

- 30 x 20 mm.
- 50 x 30 mm.
- 60 x 90 mm.

These are preliminary physical dimensions.

Final formats depend on printer compatibility,
label stock and scanning validation.

PDF output must preserve intended physical size.

Barcode quiet zones and print contrast
must meet the selected symbology requirements.

Labels must be tested using real scanners.

A decorative QR image is not an acceptable
substitute for a functional identifier.

Printing must not modify inventory.

Direct thermal printer integration is P1.

Platform branding on partner labels requires
separate commercial approval.

## 09. CSV and Excel import

Priority: P0.

Supported initial formats:

- CSV.
- XLSX.

Import workflow:

1. Upload an authorized file.
2. Validate format and size.
3. Select a template or map columns.
4. Parse data without executing formulas.
5. Validate product and variant identities.
6. Detect duplicates and conflicts.
7. Display a preview.
8. Display row-level validation errors.
9. Request authorized confirmation.
10. Execute controlled import operations.
11. Record results.
12. Provide a downloadable import report.

The import may include:

- Product grouping.
- Product names.
- Localized descriptions.
- Brand.
- Category.
- Collection.
- SKU.
- Existing barcode identifiers.
- Size.
- Color.
- Material.
- Selling price.
- Comparative price evidence.
- Location.
- Opening or received stock.
- Authorized image references.

SKU identifies the variant within its Store.

Product grouping must not merge unrelated variants.

Import must be idempotent.

Repeated import of the same logical data must not
create duplicate products or stock movements.

Stock changes must use approved inventory operations.

Absolute stock overwrite is prohibited.

Price changes must use approved pricing services.

Imported comparative prices require valid evidence.

Files must not execute macros, formulas or scripts.

Untrusted image URLs must not trigger unrestricted
server-side network requests.

Partial processing requires explicit documented
row-level or batch-level transaction semantics.

ImportJob and ImportRow preserve processing state.

Large imports must support bounded processing
and recovery without duplicating completed work.

Pilot target: at least 1000 SKU.

Future catalog scale test: 100000 SKU.

Targets require practical load testing.

Saved mappings and expanded bulk pricing: P1.

AI-assisted import: P2.

No import library is selected yet.

## 10. Data export

P0 export capabilities:

- Product catalog.
- SKU.
- Product identifiers.
- Current authorized prices.
- Inventory balances.
- Import processing reports.

P1 export capabilities:

- Orders.
- Inventory movements.
- Financial reconciliation.
- Authorized customer data.
- Expanded operational reports.
- External integration APIs.

Export rules:

- Enforce Store isolation.
- Enforce permissions.
- Minimize personal data.
- Prevent spreadsheet formula injection.
- Preserve explicit currency information.
- Preserve integer monetary accuracy.
- Record privileged exports.
- Apply bounded pagination or streaming.
- Avoid unrestricted bulk data access.

Exports must not modify business data.

## 11. Stripe and payment systems

Stripe Test is the approved pilot payment provider.

P0 requirements:

- Server-side order total calculation.
- Idempotent payment session creation.
- Verified webhook signatures.
- Verified payment provider identity.
- Verified payment reference.
- Verified Store and Order association.
- Verified amount and currency.
- Durable payment event history.
- Idempotent event processing.
- Financial reconciliation.
- Full and partial refunds.
- Controlled late-payment recovery.
- Explicit Test and Live separation.

Payment status must not be changed arbitrarily
through administrative forms.

A successful browser redirect alone
does not establish successful payment.

The payment provider must confirm the result.

Payment sessions must be terminated or otherwise
safely resolved before releasing affected stock.

Expired and failed payment events must also
be associated with the correct payment attempt.

Refund amounts must not exceed the authorized
remaining refundable amount.

Goods returns and money refunds remain separate.

Potential payment methods:

- Visa.
- Mastercard.
- Apple Pay.
- Google Pay.
- TWINT.
- Authorized in-store cash.
- Compatible payment terminals.

Actual method availability depends on provider,
account, country and commercial eligibility.

No specific payment method is guaranteed.

No real payment or Live configuration is authorized.

Relevant rules:

BR-071, BR-072, BR-073, BR-074, BR-075,
BR-076, BR-077, BR-078, BR-079, BR-080,
BR-081, BR-082, BR-089, BR-090 and BR-091.

## 12. Independent store payments

Each commercial store requires a clearly defined
seller-of-record and payment recipient model.

The platform must distinguish:

- Store sales.
- Customer payments.
- Refunds.
- Provider fees.
- Net payment amounts.
- Provider payouts.
- Platform fees.
- Store profitability.

Net payment amount is not necessarily
profit or a completed bank payout.

P0:

- One independent pilot store.
- Stripe Test.
- No real commercial settlement.

P1:

- Independent store payment configuration.
- Verified payment account association.
- Additional payment methods where supported.
- Payment terminal integration.
- Store-specific reconciliation.

Before onboarding a second commercial store,
the payment and legal operating model must
be selected and validated.
Amended 2026-12-19 (ADR-INDEX-025): required before
the first real online sale of an independent seller.

Stripe Connect is a candidate, not a final
approved payment infrastructure decision.

If independent seller payments require Connect
or an equivalent service earlier, its implementation
must not be deferred solely because marketplace
settlement is classified as P2.

P2:

- Multi-store Marketplace checkout.
- Independent store suborders.
- Commission calculation.
- Payment allocation.
- Partner settlements.
- Multi-currency commerce.

Illustrative business model:

- Subscription.
- Setup fee.
- Transaction commission.

CHF 99 per month and 3 percent commission
were illustrative scenarios only.

No commercial tariff has been approved.

Relevant rules: BR-099 and BR-100.

## 13. Domestic delivery and pickup

P0:

- Configurable domestic Swiss delivery.
- Store-specific shipping zones.
- Store-specific delivery methods.
- Server-side shipping rate calculation.
- Transparent order total.
- Manual picking and preparation.
- Confirmed physical handover.
- Historical shipping price snapshot.

P1:

- Pickup location selection.
- Local delivery.
- Advanced shipping tariffs.
- Carrier API integrations.
- Shipping labels.
- Shipment tracking.

Carrier candidates:

- Swiss Post.
- DHL.
- UPS.
- FedEx.
- Other approved carriers.

Illustrative demonstration tariffs:

- Postal delivery: CHF 9.
- Free postal delivery from CHF 100.
- Pickup: free.
- Local delivery: CHF 12.

These are examples, not carrier quotations
or approved commercial prices.

Only configured and authorized delivery methods
may appear at checkout.

Delivery estimates must not be invented.

Order lifecycle:

1. Reserve available stock.
2. Confirm payment.
3. Commit reserved stock.
4. Prepare the order.
5. Pack the order.
6. Confirm handover.
7. Deduct physical stock.
8. Record fulfillment completion.

Delivery status remains separate from
payment and fulfillment status.

Shipment remains P1.

Basic domestic delivery does not require
an external carrier API.

BR-097 retains its P1 priority for expanded
delivery, pickup and tracking.

## 14. International delivery

International architecture readiness: P0.

Commercial international shipping: P1.

Multi-currency commerce: P2.

Each Store independently configures:

- Destination countries.
- Regions.
- Postal code coverage.
- Shipping methods.
- Carrier availability.
- Delivery rates.
- Free-shipping conditions.
- Weight-based conditions.
- Estimated delivery times.
- Product restrictions.
- International return conditions.

Required model specifications:

- ShippingZone.
- ShippingZoneDestination.
- ShippingMethod.
- ShippingRate.
- ProductCustomsData.
- ShipmentCustomsData.

The first four specifications are P0.

The customs specifications are P1.

International destinations remain disabled
until authorized and validated.

Required commercial validation:

- Applicable export rules.
- Applicable import rules.
- Tax treatment.
- Customs classification.
- Country of origin.
- Declared commercial value.
- Import duty responsibility.
- Required customs documents.
- Carrier conditions.
- Restricted goods.
- International consumer obligations.
- International return procedures.

Customers must understand before payment
whether import duties and taxes are included
or may be payable separately.

No unsupported tax exemption or duty estimate
may be presented as guaranteed.

CHF remains the initial order currency.

International shipping in CHF is conceptually
supported during P1.

Country-specific tax rules, duties and legal
requirements require separate current verification.

## 15. Returns and reverse logistics

P0:

- Authorized return request handling.
- Identification of the original order item.
- Quantity validation.
- Return reason.
- Physical receipt confirmation.
- Product inspection.
- Controlled stock disposition.
- Full or partial financial refund.
- Audit history.

Returned goods must not automatically
become available inventory.

Inspection determines whether goods are:

- Available for resale.
- Unavailable.
- Damaged.
- Subject to further investigation.

A refund does not automatically prove
that physical goods were returned.

A received return does not automatically
prove that money was refunded.

P1:

- Carrier return labels.
- International return logistics.
- Expanded customer return workflows.
- Automated return notifications.

Applicable consumer rights and store return
policies require legal and commercial review.

## 16. Product media and Cloudflare R2

Approved storage direction:

- Cloudflare R2 for object storage.
- Cloudflare CDN for authorized public media.
- Neon PostgreSQL for metadata.
- Vercel for the application.
- MediaStorageAdapter for provider independence.

AWS SDK v3 and Sharp are implementation candidates.

Compatibility must be verified before installation.

ProductMedia is the authoritative metadata record.

Binary image content is not stored in PostgreSQL.

Originals remain private.

Approved public derivatives may be shared across
Storefront and Marketplace.

The same authorized image must not be duplicated
solely because it appears in multiple channels.

Upload lifecycle:

1. Resolve authenticated Store context.
2. Validate media permissions.
3. Create a controlled upload intent.
4. Issue a short-lived signed upload URL.
5. Upload to a private staging location.
6. Verify actual file size and format.
7. Decode with bounded resource limits.
8. Correct image orientation.
9. Remove unnecessary metadata.
10. Generate approved derivatives.
11. Record validated media metadata.
12. Publish only authorized public versions.
13. Clean up expired staging objects.

Never trust file extensions or browser MIME
declarations alone.

No unrestricted remote URL fetching.

No executable files in product image storage.

SVG and other active content require separate
security review before support.

Proposed image standard:

- Catalog display ratio: 3:4.
- Recommended original: 1800 x 2400 pixels.
- Preserve important product details.
- Main product image required for publication.
- Three to six additional images recommended.
- Product image zoom.
- Variant and color associations.
- Localized meaningful image alternatives.

Proposed derivative widths:

- Thumbnail: 240 pixels.
- Catalog: 480 pixels.
- Standard: 960 pixels.
- Detail: 1800 pixels.

Proposed file size targets:

- Thumbnail: 15–30 KB.
- Catalog: 40–80 KB.
- Standard: 80–180 KB.
- Detail: 200–450 KB.
- Original: maximum 20 MB.

These limits require real image testing.

Do not upscale unnecessarily.

WebP and AVIF are supported where appropriate.

Prefer generating standard derivatives once
rather than repeatedly transforming the same image.

Avoid duplicate optimization charges.

Public cache invalidation must be tested.

Previously downloaded public images cannot
be guaranteed to disappear from third-party copies.

### Mandatory media requirements

- MEDIA-01: Tenant isolation.
- MEDIA-02: Private original storage.
- MEDIA-03: Short-lived upload authorization.
- MEDIA-04: Actual file format validation.
- MEDIA-05: Size and resolution limits.
- MEDIA-06: Remove GPS and unnecessary EXIF.
- MEDIA-07: Malicious file protection.
- MEDIA-08: Idempotent upload and scoped deduplication.
- MEDIA-09: Authorized public image publication.
- MEDIA-10: Controlled deletion and CDN invalidation.
- MEDIA-11: Backup and recovery.
- MEDIA-12: Verified image usage rights.

Deduplication must not expose information
about another Store's private files.

Image ownership and attribution must be preserved.

Product image rights must be confirmed before
using official brand or supplier photography.

P0:

- Browser upload.
- Smartphone photography.
- Product gallery.
- Variant image associations.
- Image optimization.
- Secure storage and publication.

P1:

- Bulk image upload.
- SKU-based image association.
- Authorized supplier image import.
- Expanded image editing.

P2:

- AI background removal.
- AI product recognition.
- AI-assisted localized descriptions.
- Personal virtual fitting room.

AI must not misrepresent actual product color,
condition, material or physical characteristics.

Customer body images and measurements require
separate privacy architecture.

Existing Virtual Styling remains unchanged.

### Storage cost assumptions

Planning scenario:

- 500 product models per Store.
- Four original images per model.
- Average original: 2 MB.
- Additional derivatives: 0.5 MB per original.

Estimated storage:

- One Store: 5 GB.
- Ten Stores: 50 GB.
- One hundred Stores: 500 GB.
- One thousand Stores: 5000 GB.

These are decimal storage estimates.

The earlier comparison used an R2 planning
assumption of USD 0.0185 per GB per month.

This tariff assumption must be reverified
against official pricing before procurement.

Storage-only scenario:

- One Store: USD 0.0925 per month.
- Ten Stores: USD 0.925 per month.
- One hundred Stores: USD 9.25 per month.
- One thousand Stores: USD 92.50 per month.

These figures exclude operations, processing,
backup, taxes, additional CDN services and
other applicable infrastructure costs.

They are not complete provider invoices.

## 17. Notifications

P0:

- Authoritative order status views.
- Operational tasks in Business Center.
- Low-stock information.
- Payment and fulfillment state visibility.
- Relevant integration error visibility.

P0 operational information is derived
from authoritative business data.

It must not depend on an external email service.

P1:

- Automated transactional email.
- Push notifications.
- SMS.
- Notification preferences.
- Automated commercial documents.

P2:

- WhatsApp Business.
- Advanced marketing automation.
- Personalized marketing campaigns.

Customer notification events:

- Order created.
- Payment confirmed.
- Payment failed.
- Order preparation.
- Ready for pickup.
- Order dispatched.
- Delivery confirmed when verified.
- Return status changed.
- Refund confirmed.
- Product availability subscription.
- Price reduction subscription.

Employee operational events:

- New order.
- Low stock.
- Order preparation task.
- Return request.
- Payment reconciliation discrepancy.
- Integration failure.

Each Store has its own notification identity,
branding and authorized contact details.

Messages support DE, FR, IT and EN.

Transactional messages and marketing messages
must be handled separately.

Marketing requires appropriate legal grounds
and subscription controls.

Unsubscribe and preference management must
be available where required.

Email authentication and sender verification
must be validated before commercial sending.

Candidate technologies:

- Resend.
- Postmark.
- React Email.

No notification provider has been selected.

Provider pricing and deliverability must
be evaluated before implementation.

Notification remains P1.

BR-098 retains its approved P1 priority.

## 18. Automatic synchronization and events

Critical inventory and payment operations
remain synchronous and transactional.

External notifications must not replace
authoritative inventory reservations.

P1 uses the Transactional Outbox pattern.

Business data and the corresponding outbox
event are committed in the same transaction.

An independent processor handles delivery
to external systems.

Event processing must support:

- Durable event identity.
- Store identity.
- Event type.
- Aggregate identity.
- Aggregate version where needed.
- Payload schema version.
- Processing state.
- Attempt count.
- Next retry time.
- Processing lease.
- Last classified error.
- Completion time.

Delivery may occur more than once.

Consumers must therefore be idempotent.

Do not claim exactly-once external delivery
without a verified provider contract.

Retry policies must use bounded attempts
and appropriate backoff.

Permanent failures require a controlled
failed-event workflow.

Manual replay requires authorization.

Replay must not duplicate payments,
refunds or inventory movements.

Dependent events require explicit ordering
or version conflict handling.

Integration monitoring includes:

- Last successful synchronization.
- Pending event count.
- Failed event count.
- Oldest pending event.
- Provider response status.
- Unresolved reconciliation differences.

Store owners see authorized Store-specific
integration information.

Platform administrators see information
allowed by platform permissions.

Candidate processing technologies:

- Vercel Cron.
- Dedicated background processor.
- Managed event processing service if needed.

Sentry is a monitoring candidate.

No scheduler or monitoring provider is selected.

Scheduler frequency and execution limits
must be verified before implementation.

BR-065 and BR-066 remain P1.

## 19. Security, reconciliation and recovery

Mandatory synchronization requirements:

- SYNC-01: Store isolation.
- SYNC-02: Unique event identity.
- SYNC-03: Idempotent processing.
- SYNC-04: Controlled retry policy.
- SYNC-05: Bounded retry attempts.
- SYNC-06: Integration error history.
- SYNC-07: Authorized safe replay.
- SYNC-08: Webhook authenticity verification.
- SYNC-09: Dependent event ordering.
- SYNC-10: Personal data protection.
- SYNC-11: Processing delay monitoring.
- SYNC-12: Regular reconciliation.
- SYNC-13: Duplicate financial operation protection.
- SYNC-14: Failure recovery.
- SYNC-15: Test and Production separation.

Secrets must not appear in:

- Source code.
- Browser bundles.
- Public configuration.
- Documentation.
- Diagnostic output.
- Ordinary application logs.

Provider credentials must use approved
server-side secret storage.

Apply least-privilege provider permissions.

Validate webhook signatures before trusting
external event payloads.

Protect integration endpoints with appropriate
authentication and request limits.

Use bounded input sizes and processing times.

Prevent unrestricted server-side network requests.

Audit privileged configuration changes.

Reconcile authoritative stock with external POS
where supported.

Reconcile financial operations with provider data.

Recover failed or expired reservations independently
of optional notification infrastructure.

Database and media recovery must be tested.

Environment boundaries:

1. Local DEV.
2. Isolated Test DB.
3. Neon DEV.
4. Vercel Preview.
5. Production.

No automatic production migration during build.

No destructive production seed.

No automatic fake payment in Production.

No production credentials in test environments.

Schema evolution follows:

Expand — Migrate — Validate — Switch — Contract.

## 20. Priorities and acceptance criteria

### P0 — First Swiss pilot

- Independent Store commerce core.
- Native POS.
- Shared authoritative inventory.
- Product identifiers.
- Manual identifier lookup.
- Label generation and printing.
- CSV and Excel import.
- Catalog and inventory export.
- Stripe Test.
- Payment event validation.
- Financial reconciliation.
- Controlled returns and refunds.
- Basic domestic delivery.
- Shipping zone architecture.
- Secure media storage.
- Product gallery and smartphone photography.
- Operational status and task views.
- Tenant isolation and authorization.
- Audit and recovery.

### P1 — Expanded integrations

- External POS.
- Mobile and external scanning.
- Optional item serialization.
- Advanced equipment support.
- Expanded exports and APIs.
- Independent commercial payment configuration.
- Additional payment methods.
- Payment terminals.
- Pickup and local delivery.
- International delivery.
- Customs data.
- Carrier APIs and shipment tracking.
- Bulk media workflows.
- Automated notifications.
- Transactional Outbox.
- External reconciliation.

### P2 — Advanced development

- AI product digitalization.
- RFID.
- Multi-store checkout.
- Independent Marketplace suborders.
- Commission and settlement automation.
- Multi-currency commerce.
- Advanced logistics optimization.
- AI media processing.
- Personal virtual fitting room.
- Advanced marketing automation.

### Acceptance targets

- INT-QG-01: No unauthorized cross-store access.
- INT-QG-02: No negative inventory.
- INT-QG-03: One successful last-unit reservation.
- INT-QG-04: Idempotent operation retries.
- INT-QG-05: Complete stock movement history.
- INT-QG-06: No duplicate imported variants.
- INT-QG-07: Valid machine-readable labels.
- INT-QG-08: Verified payment events.
- INT-QG-09: No duplicate financial operations.
- INT-QG-10: Controlled refund limits.
- INT-QG-11: Correct shipping price snapshots.
- INT-QG-12: Unsupported destinations rejected.
- INT-QG-13: Private media access protected.
- INT-QG-14: Original media recovery tested.
- INT-QG-15: Authorized publication only.
- INT-QG-16: Integration retry recovery.
- INT-QG-17: Verified reconciliation results.
- INT-QG-18: Test and Live isolation.
- INT-QG-19: Four-language interface validation.
- INT-QG-20: No regression in existing product lines.

Performance targets:

- Catalog LCP at the 75th percentile: <= 2.5 s.
- CLS: <= 0.1.
- INP: <= 200 ms.
- Catalog API p95: <= 300 ms.
- Search API p95: <= 500 ms.
- Identifier lookup target: below one second.

Workload, device and network conditions
must be defined before measuring acceptance.

These are targets, not measured results.

Pilot assortment target: at least 1000 SKU.

Future scale validation: 100000 SKU.

### Open implementation decisions

- Exact import parsing library.
- Barcode and PDF generation libraries.
- Supported hardware models.
- R2 account configuration and data location.
- Image processing runtime.
- Verified storage and processing tariffs.
- Backup and recovery implementation.
- Commercial payment account structure.
- External POS vendor contracts.
- Carrier contracts and tariffs.
- Country-specific legal and tax requirements.
- Notification provider.
- Background processing service.
- Monitoring provider.
- Detailed load testing conditions.
- Commercial subscription and commission pricing.

### Official verification references

- https://developers.cloudflare.com/r2/
- https://developers.cloudflare.com/r2/pricing/
- https://vercel.com/docs/vercel-blob
- https://docs.stripe.com/
- https://docs.stripe.com/connect
- https://www.gs1.org/
- https://www.post.ch/
- https://www.bazg.admin.ch/
- https://www.estv.admin.ch/
- https://resend.com/docs
- https://postmarkapp.com/developer
- https://docs.sentry.io/

These references identify official sources
for implementation-time verification.

They do not establish provider approval,
commercial eligibility or current pricing.

### Final scope statement

The architecture is documented.

The integrations are not implemented
or commercially activated by this document.

No external accounts were created.

No subscriptions were purchased.

No application code was modified.

No Prisma schema was modified.

No migration was created.

No database was modified.

No Production deployment was performed.

## Digital Studio — approved product media direction

Approved concept: 2026-12-11.

Digital Studio is a future internal module of THE STORES,
not a separate application or independent service architecture.

### Media acquisition priority

1. Authorized manufacturer and brand catalogs.
2. Authorized existing Store catalogs.
3. Smartphone photography by Store employees.
4. Optional professional digitization service.

Never require repeated photography when suitable,
accurate and authorized media already exists.

### Photography standards

Recommended total photographs per product or color:

- Clothing: 3–5.
- Footwear: 4–6.
- Bags: 4–6.
- Accessories: 2–4.
- Watches: 3–5.
- Second Story: 4–8.

These category-specific totals refine the earlier
general additional-image recommendation.

Publication policy for future implementation:

- New and Outlet: at least one accurate photograph.
- Second Story: at least three actual item photographs.
- All known material defects must be documented.
- Draft products may have no photographs.
- Initial gallery target: up to twelve photographs.
- Additional defect evidence must not be suppressed.

Existing publication behavior remains unchanged
until the relevant implementation is approved.

Preserve the existing 3:4 display standard,
1800 x 2400 recommended original resolution,
private originals and approved public derivatives.

Do not crop important product details or upscale
images unnecessarily.

### Responsive gallery

- One photograph: no redundant thumbnail navigation.
- Two or more: accessible image selection.
- Many photographs: scrollable thumbnail navigation.
- Desktop: height-aware primary image.
- Mobile: natural scrolling and touch-friendly navigation.
- Preserve image proportions and meaningful details.
- No empty thumbnail slots.
- Support accessible image enlargement.
- Preserve localized alternatives and attribution.

### Product and variant associations

Reuse suitable photographs across size variants
when their visual appearance is identical.

Associate photographs with the correct model,
color, variant or individual physical item.

Second Story condition photographs must represent
the actual item being sold.

### Authorized shared product library

Future cross-Store reuse requires:

- Verified product and color identity.
- Explicit image usage rights.
- Authorized publication and reuse scope.
- Independent Store prices and inventory.
- Tenant isolation and access control.
- No disclosure of private media or commercial data.

Shared catalog identity and matching architecture
require separate design and validation.

### Mobile digitization

Provide guided smartphone photography,
manual product identification, media review,
sorting and authorized publication.

Camera barcode scanning, supplier integrations
and AI retain their existing roadmap priorities.

### AI assistance

Future AI may assist with background removal,
orientation, lighting, sharpness, recognition,
description and localization.

Human review is required before publication.

AI must not fabricate product views, alter the
actual color, material, shape or condition,
or conceal defects.

Virtual Styling remains separate from factual
product photography.

### Implementation boundaries

This direction refines existing media requirements.
It does not authorize schema changes, migrations,
new infrastructure or production deployment.

Preserve MEDIA-01 through MEDIA-12 and the
existing security, storage and quality requirements.

Relevant existing roadmap tasks include:

- ROAD-DIGITAL-09.
- ROAD-DIGITAL-10.
- ROAD-COMMERCE-17.
- ROAD-PILOT-17.

No existing task is marked implemented or verified.
No roadmap priority is changed.

Exact task mapping, commercial pricing, supplier
rights and pilot photography costs remain pending.

## Supplement 2026-12-19 — Connection modes and inventory freshness

Status: PROPOSED unless marked otherwise.
Decisions: ADR-INDEX-026 (ACCEPTED concept), OPEN-009
(PROPOSED), ADR-INDEX-027 (PROPOSED). OPEN-009 and
Reserve & Collect are outside the mandatory launch path
(07-roadmap.md §28.4).
No roadmap identifier, BR or quality identifier is changed.

### Connection modes on §05 operating modes

| Connection mode | Inventory authority | §05 mode | Priority |
|---|---|---|---|
| Digital Store | THE STORES | Mode A — Native POS | P0 |
| Connected Store, synchronous | External POS/ERP, reserves through THE STORES protocol | Mode B | P1 |
| Connected Store, periodic | External POS/ERP, exports periodically | Mode C | P1 |
| Reserve & Collect | Either of the above | A, B or C | PROPOSED P0 for the pilot (ADR-INDEX-027) |

Each Location has exactly one inventory authority.
The authority is recorded per Location (proposed field
in 03-data-model.md Supplement 2026-12-19) and changed
only through an audited operation with a reconciliation
of balances.

Catalog synchronization from an external system does not
make it a stock authority. Import of stock as a one-time
initial balance (§09 CSV) is a controlled inventory
operation, not a synchronization mode.

### Mandatory requirements (ADR-INDEX-026, ACCEPTED)

These requirements are binding now; they do not depend on
the acceptance of OPEN-009 or ADR-INDEX-027:

- Exactly one inventory authority per Location.
- Availability shown or used for a sale or reservation is
  derived on the server from the authority's evidence.
- Stock that its authority has not confirmed is never
  sold or reserved as available; no purchase or
  reservation is promised for it.
- Periodic synchronization (Mode C) never claims zero
  double sales and is limited accordingly (§05).
- Fail-closed default: until OPEN-009 is accepted, data
  from periodic synchronization (Mode C) is not treated
  as confirmed for an online sale or reservation.
- Existing rules remain binding: BR-014, BR-046 … BR-050,
  BR-056, BR-058, BR-064.

Everything below in this supplement implements these
requirements and is PROPOSED (OPEN-009) unless stated
otherwise.

### Availability evidence

For every variant and Location the system keeps:

- the authority and source of the last value;
- the source timestamp of the last confirmed value;
- the result of the last synchronization attempt;
- unresolved conflicts.

Availability shown to customers is derived from this
evidence on the server, never from a client value.

### Freshness classes — proposed defaults (OPEN-009, PROPOSED)

| Class | Mode A / B | Mode C |
|---|---|---|
| CONFIRMED | Authority answer within the request | Age ≤ 15 minutes, no conflict, quantity above the safety buffer |
| AGING | Not applicable | Age > 15 and ≤ 60 minutes, or quantity at or below the safety buffer |
| UNCONFIRMED | Authority unavailable or timeout | Age > 60 minutes, failed synchronization, missing heartbeat or open conflict |

Thresholds and the safety buffer (proposed: 2 units) are
platform defaults; a Store may set stricter values, never
looser ones. Values are confirmed in the pilot discovery.

### Allowed customer actions — proposed (OPEN-009, PROPOSED)

| Class | Online purchase | Reserve & Collect | Display |
|---|---|---|---|
| CONFIRMED, Mode A/B | Allowed after server reservation | Immediate hold | "Available" |
| CONFIRMED, Mode C | Not in P0 | Request; hold only after shop confirmation | "Available in the shop, confirmation by the shop" |
| AGING | Not allowed | Request with shop confirmation | "Availability is being confirmed" |
| UNCONFIRMED | Not allowed | Not allowed | "Availability not confirmed — ask the shop" |

- Never promise a guaranteed purchase or reservation when
  the authority cannot confirm it.
- Show the time of the last confirmation where useful;
  do not invent delivery or pickup estimates.
- An error or outage is not shown as "sold out".
- The last unit in Mode C is a request, never an
  immediate hold.
- Every rejection caused by stale data is counted
  (pilot metric: cancellations caused by availability).

### Monitoring

- Synchronization age and failures per Store and Location.
- Alert when a Store passes from CONFIRMED to UNCONFIRMED.
- Reconciliation report: authority value, THE STORES
  projection, open reservations, difference.

### Partner discovery

Vendor, interface, update frequency and authority are
collected with the questionnaire in 07-roadmap.md §30
before any adapter is selected. No vendor is selected.
