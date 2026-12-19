# THE STORES Outlet — Architecture Decision Register

Status: approved source baseline; implementation pending.
This register is a thematic index of existing decisions, not a replacement for source requirements.
Original ADR identifiers remain unchanged. New index identifiers do not authorize new requirements.
Statuses: ACCEPTED, PROPOSED, DEFERRED, REJECTED, SUPERSEDED. Implementation status is separate.

## Original ADR register

- ADR-001 — ACCEPTED — Один проект и единая кодовая база.
- ADR-002 — ACCEPTED — Store — основная граница изоляции коммерческого партнёра.
- ADR-003 — ACCEPTED — Seller — коммерческий продавец внутри Store, а не сотрудник.
- ADR-004 — ACCEPTED — Location — физический магазин или склад.
- ADR-005 — ACCEPTED — Outlet Marketplace — агрегатор разрешённых публичных товаров независимых магазинов.
- ADR-006 — ACCEPTED — Каждый партнёр получает индивидуальную витрину.
- ADR-007 — ACCEPTED — Единый кабинет THE STORES Business.
- ADR-008 — ACCEPTED — Единый адаптивный THE STORES Mobile.
- ADR-009 — ACCEPTED — Персональная авторизация сотрудников.
- ADR-010 — ACCEPTED — Серверная проверка каждой защищённой операции.
- ADR-011 — ACCEPTED — Единая база данных с надёжной изоляцией данных коммерческих партнёров.
- ADR-012 — ACCEPTED — Обратная совместимость New и Second Story.
- ADR-013 — ACCEPTED — Подключение новых магазинов без дублирования кода.
- ADR-014 — ACCEPTED — Общая инфраструктура интеграций.
- ADR-015 — ACCEPTED — Отдельная бизнес-логика коммерческих направлений.
  Clarified by ADR-INDEX-028 (2026-12-19): direction-specific rules and extensions over one shared commercial core, not separate systems.

Source: 01-architecture.md §1.

## Thematic decision index

### 01. Общая архитектура

**ADR-INDEX-001 — ACCEPTED (existing baseline)**

Context: 1. Архитектурные решения
Decision: Единая платформа и отдельная бизнес-логика направлений.
Constraint / acceptance: Не копировать приложение для партнёров; сохранить New и Second Story.
Source: `01-architecture.md` lines 7–42.

### 02. Технологический стек

**ADR-INDEX-002 — ACCEPTED (existing baseline)**

Context: 01. Purpose and scope
Decision: Переиспользовать существующий стек.
Constraint / acceptance: Не заменять инфраструктуру без обоснования.
Source: `07-roadmap.md` lines 9–17.

### 03. Изоляция магазинов

**ADR-INDEX-003 — ACCEPTED (existing baseline)**

Context: 18. Безопасность и изоляция магазинов
Decision: Store — граница изоляции.
Constraint / acceptance: Проверять принадлежность данных на сервере и в интеграционных тестах.
Source: `03-data-model.md` lines 1055–1095.

### 04. Пользователи и полномочия

**ADR-INDEX-004 — ACCEPTED (existing baseline)**

Context: 04. Пользователи, сотрудники и полномочия
Decision: Персональная авторизация и делегирование.
Constraint / acceptance: Запрет самоповышения и защита последнего владельца.
Source: `03-data-model.md` lines 189–265.

### 05. Товары и цифровизация

**ADR-INDEX-005 — ACCEPTED (existing baseline)**

Context: 3. Товары и идентификация
Decision: Единая идентификация вариантов и импорт.
Constraint / acceptance: Уникальный SKU внутри Store; повторный импорт без дублей.
Source: `02-business-rules.md` lines 35–77.

### 06. Остатки и резервирование

**ADR-INDEX-006 — ACCEPTED (existing baseline)**

Context: 5. Складской учёт
Decision: Единый Inventory Engine.
Constraint / acceptance: Атомарные операции, журнал, точное освобождение резервов.
Source: `02-business-rules.md` lines 137–224.

### 07. POS и оборудование

**ADR-INDEX-007 — ACCEPTED (existing baseline)**

Context: 05. External POS integrations
Decision: Native POS и контролируемые внешние интеграции.
Constraint / acceptance: Периодическая синхронизация не гарантирует отсутствие двойной продажи.
Source: `05-integrations.md` lines 201–251.

### 08. Цены и скидки

**ADR-INDEX-008 — ACCEPTED (existing baseline)**

Context: 4. Ценообразование
Decision: Цены в минимальных денежных единицах.
Constraint / acceptance: История и проверяемые сравнительные цены.
Source: `02-business-rules.md` lines 78–136.

### 09. Storefront и Marketplace

**ADR-INDEX-009 — ACCEPTED (existing baseline)**

Context: 05. Outlet Marketplace
Decision: Общий каталог разрешённых товаров.
Constraint / acceptance: Один источник товара и остатка; покупка одного Store в P0.
Source: `04-user-experience.md` lines 333–392.

### 10. Заказы и платежи

**ADR-INDEX-010 — ACCEPTED (existing baseline)**

Context: 07. V0.4 Orders Payments Delivery Returns
Decision: Независимые состояния и проверенные платежи.
Constraint / acceptance: Stripe Test для демонстрации; идемпотентность и финансовая сверка.
Source: `07-roadmap.md` lines 313–396.

### 11. Доставка и возвраты

**ADR-INDEX-011 — ACCEPTED (existing baseline)**

Context: 13. Domestic delivery and pickup
Decision: Настраиваемая доставка по Швейцарии.
Constraint / acceptance: Международная активация P1; возврат товара отдельно от денег.
Source: `05-integrations.md` lines 661–727.

### 12. Business и Mobile

**ADR-INDEX-012 — ACCEPTED (existing baseline)**

Context: 12. Business Center
Decision: Единый операционный кабинет.
Constraint / acceptance: Мобильные операции используют ту же серверную логику.
Source: `04-user-experience.md` lines 772–965.

### 13. Дизайн и доступность

**ADR-INDEX-013 — ACCEPTED (existing baseline)**

Context: 11. Interface quality and accessibility
Decision: Доступные адаптивные интерфейсы.
Constraint / acceptance: Проверять четыре языка и семь ширин; применимые WCAG 2.2 AA.
Source: `06-quality-standards.md` lines 209–255.

### 14. Интеграции и данные

**ADR-INDEX-014 — ACCEPTED (existing baseline)**

Context: 03. Shared integration architecture
Decision: Общие адаптеры интеграций.
Constraint / acceptance: Критические складские операции синхронны; внешние события идемпотентны.
Source: `05-integrations.md` lines 90–134.

### 15. Безопасность

**ADR-INDEX-015 — ACCEPTED (existing baseline)**

Context: 06. Security architecture
Decision: Многоуровневая защита.
Constraint / acceptance: Проверять каждую защищённую операцию; не допускать обходов.
Source: `06-quality-standards.md` lines 66–97.

### 16. Тестирование

**ADR-INDEX-016 — ACCEPTED (existing baseline)**

Context: 05. Testing strategy and coverage
Decision: Многоуровневое тестирование.
Constraint / acceptance: Документация не является доказательством выполнения тестов.
Source: `06-quality-standards.md` lines 62–65.

### 17. Инфраструктура и восстановление

**ADR-INDEX-017 — ACCEPTED (existing baseline)**

Context: 17. Backup and disaster recovery
Decision: Проверяемое восстановление.
Constraint / acceptance: Резервные копии и сверка после восстановления до возобновления продаж.
Source: `06-quality-standards.md` lines 299–330.

### 18. Коммерческий запуск

**ADR-INDEX-018 — ACCEPTED (existing baseline)**

Context: 21. Commercial readiness
Decision: Контролируемый запуск.
Constraint / acceptance: Все применимые LAUNCH и RELEASE; отдельное разрешение Production.
Source: `06-quality-standards.md` lines 366–402.

### 19. Масштабирование

**ADR-INDEX-019 — ACCEPTED (existing baseline)**

Context: 10. V2.0 Partner Ready
Decision: Повторяемое подключение партнёров.
Constraint / acceptance: Независимые платежи до второго коммерческого продавца.
Source: `07-roadmap.md` lines 554–600.
Amendment: the payment timing constraint is tightened by ADR-INDEX-025 (2026-12-19): an independent commercial payment model and tax review precede the first real online sale of an independent seller.

### 20. Будущее развитие

**ADR-INDEX-020 — ACCEPTED (existing baseline)**

Context: 25. Long-term development
Decision: AI и примерочная как P2.
Constraint / acceptance: Не обещать точность посадки без валидации; сохранить Virtual Styling.
Source: `07-roadmap.md` lines 868–880.

## Open decisions — not approved implementation choices

| ID | Status | Question | Source |
|---|---|---|---|
| OPEN-001 | PROPOSED | Exact reservation TTL, lock order and retry policy | 03-data-model.md §22 |
| OPEN-002 | PROPOSED | Late payment and refund allocation rules | 06-quality-standards.md §23 |
| OPEN-003 | PROPOSED | Customer authentication method and complete P0 account task coverage | 04-user-experience.md §10; 07-roadmap.md §6–7 |
| OPEN-004 | PROPOSED | Independent payment architecture and Stripe Connect selection | 05-integrations.md §12 |
| OPEN-005 | PROPOSED | Provider limits, costs, monitoring and recovery capability | 06-quality-standards.md §23 |
| OPEN-006 | PROPOSED | Coverage tooling and load environment | 06-quality-standards.md §23 |
| OPEN-007 | PROPOSED | Commercial tariffs, legal review and partner agreement | 07-roadmap.md §26 |
| OPEN-008 | PROPOSED | Exact automated onboarding implementation and version mapping | 04-user-experience.md §14; 07-roadmap.md §10 |
| AR-OUT-2.4-1 | PROPOSED | Direct (non-pooler) database connection for Prisma Migrate commands | 08-decisions.md AR-OUT-2.4-1 |
| OPEN-009 | PROPOSED | Inventory data freshness policy for connected (external) inventory | 05-integrations.md, Supplement 2026-12-19; ADR-INDEX-026 |

## Priority and traceability boundaries

P0: domestic postal delivery, native POS, Stripe Test, critical reserve recovery and payment reconciliation.
P1: camera scanning, external POS, pickup/local/international delivery, automated notifications.
P2: multi-store checkout, AI, virtual fitting, RFID.
Independent seller payments must precede the second commercial seller and be available earlier if legally required.
Amended by ADR-INDEX-025: independent commercial payments and tax review precede the first real online sale of an independent seller.
Proposed by ADR-INDEX-027 (not accepted): Reserve & Collect as the first pilot scenario.
Preserve all 100 BR, 70 model specifications, 297 quality requirements and 219 roadmap tasks.
No production deployment, migration, tariff or partner agreement is authorized.
Source: 06-quality-standards.md §23–24; 07-roadmap.md §2, §26–27.

## Review limitations

Thematic summaries are not exhaustive individual ADRs. Source requirements remain binding.
Full requirement-to-task mapping and semantic reconciliation remain pending.
No application tests or database verification are claimed.

## Supplemental decisions — Customer sign-out (AUTH Stage 3.8)

Numbered ADR-AUTH-… so they cannot collide with ADR-INDEX
numbers added on other branches. Branch feature/customer-auth;
architecture: 11-account-auth-architecture.md, “Stage 3.8 —
Customer sign-out”.

**ADR-AUTH-001 — ACCEPTED (local)**

Date: 2026-12-17 (Stage 3.8a).

Decision: Sign-out answers 200 only when the session of the
signed cookie is confirmed deleted on the server; otherwise
503 SIGN_OUT_UNCONFIRMED with the cookie kept, so the customer
can retry. Implemented as a Better Auth before hook; Better
Auth settings otherwise unchanged.

**ADR-AUTH-002 — ACCEPTED (local)**

Date: 2026-12-18 (Stages 3.8b, 3.8d.3b).

Decision: Personal data on the Account page is shown only
while the server confirms that the request's session is the
one the page was rendered for (opaque HMAC view binding, check
without session refresh). Fail-closed client guard: a
confirmation per showing, I = 30 s (± 10 %), MAX = 45 s from
the last confirmed check, timeout 10 s, backoff 5–60 s for
automatic retries after a failure, reloadOnce against loops.

**ADR-AUTH-003 — ACCEPTED (local)**

Date: 2026-12-18 (Stage 3.8d.3a).

Decision: A profile write is accepted only from a page whose
view binding belongs to the request's session
(requireCustomerForView); a stale form of another session
cannot save.

**ADR-AUTH-004 — ACCEPTED (local)**

Date: 2026-12-18 (Stage 3.8d.4a).

Decision: The pending sign-out button uses aria-disabled
instead of disabled, keeps the keyboard focus, ignores repeated
activation and keeps its former look; the component never moves
the focus.

**ADR-AUTH-005 — ACCEPTED (local)**

Date: 2026-12-18 (Stages 3.8d.1, 3.8d.4).

Decision: AUTH browser and integration tests run only against
the isolated customer-auth-test database through the protected
wrapper, on a local HTTPS production preview (127.0.0.1:3200)
or the local dev server, opt-in, with synthetic data and exact
cleanup. The preview's certificate is trusted explicitly; no
TLS bypass.

Implementation status: IMPLEMENTED locally on
feature/customer-auth (commits 8b532ba … 983077e).
Not pushed, not deployed. No migration.
Open: real Safari / iPhone, autofill, frozen tab, bfcache,
real window focus, cacheComponents / Activity (BLOCKED);
session lifetime and revocation parameters remain an open
implementation decision (11-account-auth-architecture.md).
No production deployment authorized.

## Supplemental decision — Digital Studio

**ADR-INDEX-021 — ACCEPTED (concept only)**

Date: 2026-12-11.

Decision: Develop Digital Studio as a future internal
module of THE STORES for product media acquisition,
digitization and authorized catalog reuse.

Constraints:

- Prefer authorized existing photographs.
- Avoid unnecessary photography duplication.
- Preserve Store isolation and independent inventory.
- Use actual condition photographs for Second Story.
- Keep AI assistance separate from factual evidence.
- Preserve existing Virtual Styling.
- Preserve all existing roadmap tasks and priorities.

Source: `05-integrations.md`,
Digital Studio — approved product media direction.

Implementation status: PLANNED.
Detailed architecture and commercial validation pending.
No production deployment or migration authorized.

## Architecture remark — migrations through the pooler

**AR-OUT-2.4-1 — PROPOSED (not implemented)**

Context: OUT-2.4. On 2026-12-17 `npm run db:deploy` applied `20261217084517_audit_log` to DEV through `DATABASE_URL`, which points to the Neon pooler (`-pooler.`, pgbouncer in transaction mode). Prisma Migrate takes a session-level advisory lock (`pg_advisory_lock(72707369)`). After the command finished, the lock stayed on a pgbouncer server connection (pid 676).
Cause: probable, not proven. The likely cause is that the session-level lock was taken through the pooler, so its release did not reach the server connection that holds it, or that connection stayed open with the lock. This has not been reproduced or confirmed.
Risk: the next `migrate deploy` or `migrate dev` can land on another server connection, wait for this lock and fail on timeout. If it lands on the same connection, it re-acquires the lock, which hides the problem.
Decision (proposed): run migration commands over a separate direct connection (host without `-pooler.`, e.g. `DIRECT_URL` in `prisma.config.ts`), classified by the same database environment guard. The application keeps using the pooler.
Constraint / acceptance: changes ENV, the database environment guard and `prisma.config.ts`, so it needs a separate stage and owner approval before the next migration. Until then, before every migration, check `pg_locks` read-only for advisory key 72707369 and never release it by force without the owner's permission.
Source: OUT-2.4 reports of 2026-12-17.

Implementation status: NOT IMPLEMENTED.

## Supplemental decision — Unified mobile customer navigation

**ADR-INDEX-022 — ACCEPTED (concept only)**

Date: 2026-12-18.

Context: OUT-UI-01.

Decision: THE STORES is one platform with three
commercial directions: New, Outlet and Second Story.

All customer-facing mobile sections reuse one
existing mobile navigation implementation.

The five navigation entries are:

- Home: common platform entry.
- Categories: context of the current direction or store.
- Sell: common entry for selling personal clothing
  through Second Story.
- Wishlist: unified customer wishlist.
- Account: unified customer account and existing side panel.

Constraints:

- Reuse existing working components and business logic.
- Do not duplicate page implementations.
- Preserve valid contextual routes and locale.
- Preserve existing desktop behavior.
- Exclude administrative interfaces.
- Preserve Store and Seller isolation.
- Do not bypass publication or authorization policies.
- Keep legal information accessible.
- Do not bind global functionality to a DEMO store.
- Preserve existing Virtual Styling.
- Preserve all previously approved security requirements.

Development sequence:

1. Complete shared navigation and common infrastructure.
2. Complete shared customer services.
3. Develop specialized functionality for each direction.
4. Perform integrated platform acceptance.

The exact implementation order of the commercial
directions requires separate owner approval.

Second Story selling workflows, listings, pricing,
moderation, payments and seller policies require
separate architecture and implementation approval.

Implementation status: IN PROGRESS.

This decision does not authorize commercial launch,
database migrations or Production deployment.


## Supplemental decision — Unified cart entry

**ADR-INDEX-023 — ACCEPTED (concept only)**

Date: 2026-12-18.

Context: OUT-UI-01, shared customer header.

Decision: Provide one platform-level cart entry
for New, Outlet and Second Story.

- Platform route: /{locale}/cart.
- Reuse ResponsiveHeader, CartButton and CartCountProvider.
- Display the total quantity of eligible store carts.
- List independent store carts with valid storefront links.
- Reuse existing store cart pages and business logic.
- Preserve independent checkout, orders and payments.
- Keep mobile language selection in the account panel.

Security and implementation constraints:

- Resolve eligible stores on the server.
- Reuse existing validated cart cookies and cart services.
- Preserve Store and Seller isolation.
- Do not expose unpublished or unauthorized stores.
- Do not bypass demo read-only restrictions.
- Do not count a demo alias as a separate source cart.
- Do not bind the platform cart to a default DEMO store.
- Do not introduce duplicate cart storage or mutations.
- Do not assume cross-domain cookie continuity.
- Keep personalized cart responses out of shared caches.
- Distinguish empty carts from loading or service errors.
- Preserve existing storefront URLs and checkout behavior.
- Exclude administrative interfaces.

Commercial store eligibility requires an approved
publication and authorization policy.

P2 multi-store checkout remains outside this decision.

Implementation status: PLANNED.

Sources:
- ADR-INDEX-022.
- 02-business-rules.md, section 6.3.
- 10-discovery-architecture.md, routing and cart isolation.

No database migration, commercial launch or
Production deployment is authorized.


## Supplemental decisions — Outlet architecture v1.0 (2026-12-19)

Context: architecture review G0 of the proposal
"THE STORES — Digital Outlet Center v0.1" and the owner's
consolidation "Outlet Architecture v1.0" of 2026-12-19.
These entries extend the register; they do not renumber,
replace or weaken any earlier decision. All entries are
subject to the joint review by the owner and ChatGPT
before commit.

**ADR-INDEX-024 — ACCEPTED (concept only)**

Date: 2026-12-19. Owner decision R1.

Decision: A physical outlet center is a grouping of
participating physical shops, not a Store, not a Seller
and not a new commercial boundary. For the first pilot
(one center, 1–3 shops) it is represented through the
existing publication architecture without a separate
Center model.

Three independent axes are kept apart:

- Product direction: ProductLine (NEW, OUTLET, PRELOVED),
  an attribute of the product.
- Publication channel: StoreChannel and ProductPublication
  (STOREFRONT, OUTLET_MARKETPLACE, POS), where an offer is
  shown or sold.
- Center participation: whether a physical Location of a
  Store is part of a physical outlet center.

Center participation belongs to the Location (a physical
shop), not to the Store: one Store may operate shops in
several centers or none.

Pilot representation (PROPOSED detail, implementation
review required): a single center configuration — name,
address, opening hours, branding within the platform
design system and the list of participating Locations —
used by the Outlet center page; products are shown only
when the Store, channel, Seller, Product and publication
rules of 03-data-model.md §09 are satisfied.

Extension path (PROPOSED, separate ADR before
implementation): Center, CenterLocation participation with
status and dates, Domain targeting a center after ownership
verification, center staff scope with aggregate-only
permissions. Expand-only, nullable migration; rollback by
not reading the new structures. Leaving a center removes
only center visibility; Store data, orders, returns and
legal obligations remain.

Constraints:

- No copy of products, prices or stock per center.
- A demo alias never counts as a participating shop.
- Center staff never receive customer personal data,
  payout details or write access to Store data by default.
- Do not use any center's name, brand or assets publicly
  without a written agreement.

Implementation status: PLANNED.
Sources: 03-data-model.md §03, §09 and Supplement
2026-12-19; 07-roadmap.md §28.

**ADR-INDEX-025 — ACCEPTED (principle); scheme PROPOSED**

Date: 2026-12-19. Owner decision R2.

Decision: An independent commercial payment model and a
tax review are mandatory before the first real online sale
of an independent seller — not only before the second
commercial seller. Customer payments for an independent
seller are not collected on a platform account without a
validated legal and payment structure.

The concrete scheme (Stripe Connect charge type or an
alternative), seller of record, document issuer and
settlement remain OPEN-004.

Swiss VAT on electronic platforms (Art. 20a VATA, in force
since 2025-01-01) can treat the platform as the supplier
when it facilitates the sale. Whether and how it applies to
each pilot scenario, including Reserve & Collect, is a
question for a qualified tax specialist; no conclusion is
recorded here.

Supersedes in part: the timing constraint of
ADR-INDEX-019, 05-integrations.md §12 ("before onboarding a
second commercial store") and 07-roadmap.md §2, §11, §26.
Those texts remain as history; this entry is binding where
they differ.

Implementation status: PLANNED. Current code uses one
platform Stripe key without Connect; no Stripe key is
configured in Production and online checkout is closed.

**ADR-INDEX-026 — ACCEPTED (concept only)**

Date: 2026-12-19. Owner decision R3.

Decision: Three connection modes use one shared core
(catalog, publication, inventory, reservation, orders,
audit, permissions), not three systems:

- Digital Store — THE STORES is the inventory authority
  (05-integrations.md §05 Mode A, native POS).
- Connected Store — the shop keeps its ERP/POS; THE STORES
  integrates catalog, stock, orders and prices (Mode B
  synchronous or Mode C periodic).
- Reserve & Collect — digital showcase, confirmed
  availability, reservation, payment and pickup in the
  shop; it runs on either authority above. This mode is
  PROPOSED only (ADR-INDEX-027) and is not accepted by
  this entry.

Invariants:

- Exactly one inventory authority per Location at any
  time; switching authority is an audited, reconciled
  operation.
- Partners are not required to replace working software.
- Two independent sources of stock for one physical item
  are not allowed: the external system is either the
  authority (THE STORES holds a projection) or the
  integration is read-only for catalog.
- Mandatory: stock that its inventory authority has not
  confirmed is never sold or reserved as available, and
  no purchase or reservation is promised to the customer
  for it. Availability is derived on the server from the
  authority's evidence, never from a client value.
- PROPOSED (OPEN-009): the freshness classes, thresholds,
  safety buffer, allowed-action matrix and customer
  wording that implement the mandatory rule.
- Periodic synchronization (Mode C) never guarantees zero
  double sales; it is labelled and limited accordingly.

Priorities are unchanged: external POS remains P1
(BR-023, ROAD-PARTNER-ROAD-13); the authority field and
adapter contract are prepared in the inventory engine so
that a Connected Store needs no redesign.

Implementation status: PLANNED.

**ADR-INDEX-027 — PROPOSED (not accepted)**

Date: 2026-12-19. Owner request R4.

Proposal: Reserve & Collect is the first controlled pilot
scenario: online reservation of a confirmed variant at a
named shop; payment and handover in the shop, on the
shop's own POS or terminal.

Priority change requested: pickup reservation (BR-097, P1)
becomes P0 for the pilot scenario only. Domestic delivery,
Stripe Test, online payment, returns and the rest of the
P0 commerce scope stay P0 and remain the mandatory final
goal (ROAD-ORDER-01…35, V1.0 Commercial Ready).

Why: it verifies the hardest question — reliable
availability of a size in a physical shop — with real
shops before online payment, delivery and settlement
exist; it avoids collecting customer money on behalf of
partners (ADR-INDEX-025).

Consequences: the pilot needs reservations with expiry
(BR-046…049, BR-058), a staff confirmation and handover
screen, customer notifications, anti-abuse limits,
monitoring and the DEMO/COMMERCIAL separation before any
real shop is published. Business rules:
02-business-rules.md Supplement 2026-12-19.

Rejected alternatives: online payment first (blocked by
OPEN-004 and the tax review); catalog-only showcase (does
not prove availability).

Open: the tax and legal role of the platform in an
intermediated reservation (ADR-INDEX-025); hold time and
no-show policy; whether reservations of Mode C shops need
shop confirmation before the hold.

Requires owner approval before any implementation.
Not part of the mandatory launch path (07-roadmap.md
§28.4).

**ADR-INDEX-028 — ACCEPTED (concept only)**

Date: 2026-12-19. Owner decision (architecture v1.0,
point 7).

Decision: Outlet, New and Second Story use one commercial
core: identity, Store and Seller, catalog, publication,
pricing, inventory and reservations, cart, checkout,
orders, payments, fulfillment, returns, audit and
permissions. Direction differences are implemented as
rules and extensions of these shared services, never as
copies of them.

Current evidence (main 344397c): orders, inventory, cart
and payments contain no direction branches; direction
rules live in src/lib/product-rules.ts and in database
CHECK constraints and triggers (condition only for
PRELOVED; a private Seller sells only PRELOVED); the Sell
page is one shared component.

Extension points:

- Product rules per line (condition, compare-at price
  evidence, required attributes and media).
- Seller types (HOUSE, BRAND, SHOP, PRIVATE) with their
  permissions and obligations.
- Publication and presentation per channel and line.
- Return, warranty and payout policies per seller type
  and line, applied by the shared order and payment
  services.

Requires separate approval before implementation
(ADR-INDEX-022): Second Story private-seller payouts and
identity checks, tax treatment (ADR-INDEX-025), unique
single items (SerializedItem), condition evidence and
return rules.

Clarifies ADR-015 and ADR-INDEX-001 without replacing
them.

Implementation status: core shared (existing); extension
points PLANNED.

**ADR-INDEX-029 — ACCEPTED (concept only)**

Date: 2026-12-19. Owner decision (architecture v1.0,
point 8).

Decision: responsibility boundary between a Store and the
platform.

The Store is responsible for its commercial data and
operations: catalog, prices and discounts, stock and
reservations, carts, checkout, orders, customer records of
the Store, payments received for its sales under the
approved model (ADR-INDEX-025), fulfillment, returns,
legal pages and seller information, employees and
branding.

The platform is responsible for identity (User, sessions,
CustomerProfile), navigation and shared interface, shared
read views over eligible Store data (Outlet directory,
cross-store catalog, wishlist, cart entry), operator
functions (admission, pause, moderation) and the future
orchestration of cross-store operations.

Rules:

- The platform never owns a copy of a Store's prices,
  stock or orders; shared views are derived, keyed by
  Store and channel, and carry their freshness.
- The platform changes Store data only through audited
  operator operations with explicit permissions.
- A Store never reads or changes another Store's data.

No architectural obstacle to a future cross-store cart,
order and payment (P2, separate ADR):

- Every commercial operation of a Store is exposed as a
  server service with idempotency keys and explicit
  actor, Store and channel, callable from pages, APIs,
  POS, integrations or a platform orchestrator alike.
- Every order stays a Store order with its own number,
  snapshot, payment state and fulfillment; a future
  MarketplaceOrder (03-data-model.md §16, P2) groups
  Store orders and never replaces them.
- Per-Store carts remain the source of truth; the
  platform cart entry (ADR-INDEX-023) only aggregates.
- The payment scheme selected under OPEN-004 is evaluated
  for later split payments to several sellers.
- Customer identity across Stores uses verified
  CustomerIdentity links to the User (03-data-model.md
  §12), which a cross-store order history needs.

Known deviations on main 344397c, to be resolved in the
named packages: the platform root opens the demo Store
(D-6; A); payments use one platform account (G0-02; G);
Store legal pages are drafts (C, before F2); Store
Customer and User are not linked (G).

Implementation status: PLANNED.

## Open decision — inventory freshness

**OPEN-009 — PROPOSED**

Question: when connected inventory data is old, missing or
in conflict, what may the customer do? Proposed policy:
05-integrations.md, Supplement 2026-12-19.

No database migration, commercial launch or
Production deployment is authorized.
