# THE STORES — Discovery Architecture

Date: 2026-12-14
Repository baseline: 1c44335
Customer navigation concept: APPROVED
Technical specification: PROPOSED
Implementation status: PLANNED

## 01. Strategic objective

Build a digital shopping center connecting
independent stores, customers and physical retail.

Provide a simple customer experience supported
by a powerful shared commerce infrastructure.

Competitive superiority is a measurable objective,
not a verified current achievement.

## 02. Binding architecture

Existing ADR-001 through ADR-015 remain binding.

- One project and shared codebase.
- Store is the commercial isolation boundary.
- Seller is a commercial seller, not an employee.
- Location is a physical store or warehouse.
- Shared PostgreSQL with strict tenant isolation.
- Independent storefront branding and configuration.
- One authoritative inventory source.
- No duplicated application per partner.
- Preserve New, Second Story and Virtual Styling.
- Independent deployment remains an open proposal.

## 03. Competitive reference set

Public feature research considered:

- FoxTown: digital shopping center organization.
- Bicester Collection: boutique identity.
- Zalando: catalog and filtering.
- Farfetch: merchant aggregation.
- BESTSECRET: controlled access to offers.
- ABOUT YOU: brand discovery.
- YOOX: outlet assortment.
- THE OUTNET: premium outlet discovery.
- Zara: physical and online retail connection.
- Massimo Dutti: premium storefront experience.
- idealo: offer comparison.
- Google Shopping: product data standardization.
- Shopify: commerce and retail automation.

Additional reference: HYPEIBIZA for size-aware
sneaker offer comparison.

This is public feature research, not a controlled
performance or commercial benchmark.

Competitor superiority remains unverified.

## 04. Approved customer navigation

The platform preserves three commercial lines:

- New.
- Outlet.
- Second Story.

Outlet has three primary navigation entries:

1. Stores.
2. Categories.
3. Special Offers.

Stores is the default Outlet destination.

Stores answers: Where do I want to shop?
Categories answers: What do I want to buy?
Special Offers answers: How can I save more?

Brands and Products are not separate primary tabs.

Brand discovery remains available through search,
filters and dedicated brand result pages.

All Products remains available within Categories.

The customer navigation does not change the
underlying commercial data model.

## 05. Stores

Display eligible participating stores.

Support both single-brand and multi-brand stores.

Store directory capabilities:

- Store name and approved visual identity.
- Store category and description.
- Search by store name and represented brands.
- Links to independent storefronts.
- Eligible public assortment information.
- Verified special offers when applicable.

Store and Brand remain separate data entities.

A store can represent multiple brands.
A brand can be represented by multiple stores.

No unverified commercial partnership may be implied.

## 06. Categories

Provide shared product discovery across stores.

Support hierarchical marketplace categories
and category-specific product attributes.

Example:

Shoes -> Sneakers -> EU size 42 -> available offers.

Support filtering by:

- Store.
- Brand.
- Category.
- Size.
- Color.
- Price.
- Valid discount.
- Availability.
- Category-specific attributes.

Support All Products and relevant sorting.

Categories use a controlled shared taxonomy.
Stores map local categories to that taxonomy.

Navigation reflects eligible published assortment.
Category definitions must not be duplicated per store.

## 07. Special Offers

Outlet products do not require a comparative price.

Special Offers is not a duplicate of the entire
Outlet assortment.

Only eligible and genuinely special offers
may appear in this section.

Proposed offer types:

- Additional price reductions.
- Limited-time promotions.
- Clearance offers.
- Last-piece offers with genuine special benefit.

Low stock alone does not prove a discount.

Never display invented discounts, artificial
countdowns or false scarcity.

The same product may appear in its storefront,
Categories and Special Offers.

Do not duplicate products, prices or inventory.

P0 preserves approved pricing requirements:

- BR-026 through BR-040.
- Integer monetary values in Rappen.
- Tax-inclusive customer prices.
- Server-authoritative pricing.
- Atomic price history.
- Verified comparative price evidence.
- Automatic hiding of invalid discounts.
- Discount percentage rounded down.
- Outlet without mandatory comparative price.
- Immutable order price snapshot.
- Price revalidation before payment.

P0 Special Offers implementation requires an
approved eligibility rule using verified price data.

If no eligible offers exist, display an honest
empty state. Do not fabricate offers.

P1 preserves approved promotion requirements:

- BR-041: scheduled promotions.
- BR-042: bulk price changes.
- BR-043: tax categories.
- BR-044: coupons and compatibility rules.

The full Promotion engine remains P1.

The proposed distinction between regular price,
Outlet price and promotional price must be
validated against PriceHistory and PriceEvidence.

Do not introduce redundant price sources.

Swiss PBV compliance requires legal verification
before commercial launch.

## 08. Shared data model

Reuse existing entities:

- Store, Seller, Domain and Location.
- Brand, Category and Product.
- ProductVariant and InventoryLevel.
- Membership and order models.

Preserve documented planned entities:

- MarketplaceBrand.
- MarketplaceCategory.
- StoreChannel.
- ProductPublication.
- ProductIdentifier.
- CatalogProjection.
- PriceHistory.
- PriceEvidence.
- Promotion at its approved priority.

Exact schema changes require separate review.

Distinguish:

1. Shared product identity.
2. Exact product variant.
3. Independent store offer.

Never merge products by title alone.

Use verified identifiers and variant attributes.

P0 may display independent offers.
Verified product grouping and comparison
remain a proposed later enhancement.

PostgreSQL is the proposed initial search engine.
External infrastructure requires measured need.

## 09. Proposed URL architecture

Platform routes:

- /{locale}
- /{locale}/outlet
- /{locale}/outlet/categories
- /{locale}/outlet/categories/{slug}
- /{locale}/outlet/offers
- /{locale}/outlet/products
- /{locale}/outlet/brands/{slug}
- /{locale}/search

Independent storefront routes:

- /s/{site}/{locale}
- /s/{site}/{locale}/products
- /s/{site}/{locale}/p/{slug}
- /s/{site}/{locale}/cart
- /s/{site}/{locale}/checkout
- /s/{site}/admin

Preserve existing storefront URLs.

Reserve equivalent architecture for New and
Second Story without changing their behavior.

Support verified partner domains.

Separate platform and storefront navigation.

Preserve locale and shareable filter state.

Define canonical URLs, hreflang and indexability.

Keep carts and checkout scoped to a single store
during the initial pilot.

Cross-domain cart continuity requires a separate
secure design. Cookie sharing is not assumed.

## 10. Discovery requirements

- DISC-01: Outlet defaults to Stores.
- DISC-02: Stores, Categories, Special Offers.
- DISC-03: Independent storefront access.
- DISC-04: Multi-brand store support.
- DISC-05: Cross-store brand discovery.
- DISC-06: Authorized publications only.
- DISC-07: One authoritative inventory source.
- DISC-08: Same-variant filter matching.
- DISC-09: Price matches eligible availability.
- DISC-10: Accurate eligible facet counts.
- DISC-11: Complete results with pagination.
- DISC-12: Public data allowlist.
- DISC-13: Single-store checkout in P0.
- DISC-14: Primary data revalidation before payment.
- DISC-15: No code duplication for new stores.
- DISC-16: Verified special offer eligibility.
- DISC-17: Consistent price across sales surfaces.
- DISC-18: Honest empty states.
- DISC-19: Global search for stores, brands, products.
- DISC-20: Accessible and localized navigation.

These are supplemental requirements, not new
canonical roadmap task identifiers.

## 11. Security and isolation

- Deny by default.
- Least privilege.
- Personal employee authentication.
- Server-side authorization.
- Tenant-scoped queries.
- Tenant-consistent database relationships.
- Verified domain and host boundaries.
- Partner lifecycle and publication controls.
- Tenant-aware caches and search projections.
- Independent carts and order access.
- Atomic stock operations.
- Critical operation audit history.
- Public endpoint abuse protection.
- Safe removal of obsolete authorization.
- Negative tests with independent stores.

Existing authorization is a foundation,
not proof of complete security acceptance.

## 12. Technical findings

All findings remain OPEN.

| ID | Finding or verification gap |
|---|---|
| TECH-01 | Search limited to 500 products |
| TECH-02 | Catalog loads matches before pagination |
| TECH-03 | Filters may match different variants |
| TECH-04 | Display price may not match eligible variant |
| TECH-05 | Pagination exposes at most 480 products |
| TECH-06 | Facets derived from broad loaded result sets |
| TECH-07 | Search is currently store-scoped |
| TECH-08 | Limited searchable product attributes |
| TECH-09 | Cross-store classification constraints |
| TECH-10 | Variant/location tenant consistency |
| TECH-11 | Store-scoped SKU uniqueness |
| TECH-12 | Normalized variant identity uniqueness |
| TECH-13 | Public inventory location ownership |
| TECH-14 | Tests permit split variant matching |
| TECH-15 | Obsolete Basic Auth module remains |
| TECH-16 | Repeated authorization logic |
| TECH-17 | Independent authorization of protected reads |
| TECH-18 | Absolute stock writes versus reservations |
| TECH-19 | Explicit store routes on partner domains |
| TECH-20 | Two-store PostgreSQL isolation evidence |

Findings are based on static repository inspection.

Not every finding is a demonstrated defect.

Store-scoped search is correct for store navigation.
Marketplace search is a separate capability.

Validate findings through targeted tests and
isolated PostgreSQL environments.

## 13. Proposed measurable quality targets

Existing approved quality standards take precedence.

- Catalog p95: <= 300 ms.
- Search p95: <= 500 ms.
- LCP: <= 2.5 seconds.
- INP: <= 200 ms.
- CLS: <= 0.1.
- Lighthouse Mobile performance: >= 90.
- WCAG 2.2 AA.
- Responsive coverage: 320 to 1920 CSS px.
- Locales: DE, FR, IT, EN.
- Pilot: at least 1000 SKU.
- Load test target: 100000 SKU.
- Future capacity study: 1000000 SKU.
- Zero observed cross-tenant access violations.
- Zero observed duplicate sales in concurrency tests.
- Zero incorrect product matches in acceptance data.
- No code duplication for new stores.
- One action from platform home to Outlet.
- Three primary Outlet navigation entries.
- Proposed product discovery scenario: <= 30 seconds.
- Five initial usability participants complete
  required scenarios without assistance.

Use documented measurement conditions.

These are targets, not measured achievements.

## 14. Priority and roadmap boundaries

Existing approved P0/P1/P2 priorities prevail.

P0 direction:

- Secure Foundation.
- Digital Store and Retail Engine.
- Independent storefront.
- Authorized marketplace discovery.
- Stores and Categories.
- Special Offers eligibility and honest empty state.
- Variant-aware catalog and inventory.
- Single-store checkout.
- Existing approved native POS scope.

P1 direction:

- Full Promotion engine.
- Proposed verified offer comparison.
- Proposed favorite stores and brands.
- Proposed price and availability notifications.
- Existing approved external POS and camera scanning.
- Existing approved delivery and pickup extensions.

P2 direction:

- Multi-store checkout.
- AI styling and virtual fitting.
- Future advanced retail automation.

Independent payment requirements remain subject
to existing legal and commercial release gates.

Canonical roadmap: 07-roadmap.md.

Execution follows existing version dependencies:

- V0.1 Foundation.
- V0.2 Digital Store.
- V0.3 Retail Engine.
- V0.4 Storefront and Marketplace.
- V0.4 Orders Payments Delivery Returns.
- V0.5 Business Center and Mobile Workspace.
- V1.0 Commercial Ready.
- V2.0 Partner Ready.

The approved roadmap is not replaced.

## 15. Acceptance requirements

- Map supplemental requirements to existing tasks.
- Reproduce confirmed defects with tests.
- Resolve security and integrity blockers.
- Verify TypeScript and ESLint.
- Verify relevant automated tests.
- Verify isolated PostgreSQL integration.
- Verify browser and responsive behavior.
- Verify all four locales.
- Preserve existing functionality.
- Record measurable performance evidence.
- Validate navigation with real users.
- Review exact changes before release.

Preserve:

- 15 original ADR decisions.
- 100 business rules.
- 70 data model specifications.
- 297 quality register identifiers.
- 219 canonical roadmap tasks.

No roadmap task is marked VERIFIED here.

## 16. Open decisions

- Exact category hierarchy and attributes.
- Exact Special Offers P0 eligibility rule.
- Detailed pricing presentation and legal compliance.
- Canonical URL and SEO policy.
- Domain verification and host routing.
- Cross-domain cart continuity.
- Shared product identity schema.
- Search indexing and invalidation.
- Payment and settlement architecture.
- Commercial partner agreements.
- Existing unresolved decisions.
- Controlled competitor benchmarks.

## 17. Next implementation step

Complete formal ROAD-FOUND-01 acceptance
and evidence mapping.

Then proceed to:

- ROAD-FOUND-02: dedicated development branch.
- ROAD-FOUND-03: isolated environments.
- ROAD-FOUND-04: Store data model.
- ROAD-FOUND-05: Store lifecycle.
- ROAD-FOUND-06: Better Auth authorization.

Continue according to the canonical roadmap.

No Production changes, database writes,
migrations, commits or deployment are authorized
by this document.

## Supplement 2026-12-19 — finding status

Re-checked read-only on integration/out-ui-01-auth (288b06c).
Findings remain open; owning packages from
07-roadmap.md §28:

| Finding | Status 2026-12-19 | Package |
|---|---|---|
| TECH-01 … TECH-03, TECH-05 … TECH-08 | Open | D |
| TECH-04 | Open | D (data), C (display) |
| TECH-09, TECH-10, TECH-13 | Open | A / D |
| TECH-11, TECH-12 | Open: no unique SKU per Store | D |
| TECH-14 | Open | D |
| TECH-15 | Open: module unused, not removed | A |
| TECH-16, TECH-17 | Open: role map exists, catalog missing | A |
| TECH-18 | Open: absolute stock writes in admin | E |
| TECH-19 | Open: no domain ownership verification | B |
| TECH-20 | Open | A |

End of Discovery Architecture.
