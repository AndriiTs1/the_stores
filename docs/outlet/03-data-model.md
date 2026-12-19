# THE STORES — Outlet Data Model

Дата: 2026-12-11
Статус: утвержденное архитектурное направление.
Назначение: проектирование целевой модели данных.
Реализация и миграции не выполнялись.

## 01. Назначение и границы архитектуры

THE STORES включает три направления:

- New.
- Outlet.
- Second Story.

Текущий этап относится только к Outlet.

Цель — универсальный интернет-магазин под ключ,
используемый независимыми коммерческими партнерами.

Каждый магазин получает:

- Собственное название и оформление.
- Собственный домен или адрес витрины.
- Собственный ассортимент.
- Собственные остатки.
- Собственных сотрудников.
- Собственных клиентов.
- Собственные заказы и финансовые операции.
- Рабочий кабинет и мобильный интерфейс.
- Возможность публикации товаров в общем Outlet.

Все магазины используют единое программное ядро.

Дублирование приложения для каждого магазина запрещено.
Дублирование источников остатков запрещено.

Первый пилот — один демонстрационный Outlet-магазин.
Используются тестовые данные и тестовые платежи.
Официальное партнерство с FoxTown не предполагается.

Связанные документы:

- README.md.
- 01-architecture.md.
- 02-business-rules.md.

Все 100 утвержденных бизнес-правил сохраняют силу.

Приоритеты:

- P0 — обязательное ядро.
- P1 — дальнейшее коммерческое развитие.
- P2 — расширенные возможности платформы.

Названия новых моделей являются проектными.
Физическая схема уточняется перед реализацией.

## 02. Существующая схема Prisma

Технологическая основа:

- Next.js.
- React.
- TypeScript.
- Prisma 7.10.1.
- PostgreSQL / Neon.
- PrismaPg Adapter.
- Better Auth.
- Stripe.
- Zod.
- Vitest.
- Playwright.

Существующие модели — 21:

| Модель | Решение |
|---|---|
| Store | Расширить |
| Domain | Сохранить и расширить |
| StaffUser | Проверить зависимости перед выводом |
| Category | Сохранить и усилить связи |
| Brand | Сохранить и усилить связи |
| Collection | Сохранить и усилить связи |
| Seller | Сохранить и расширить |
| Product | Расширить |
| ProductVariant | Расширить |
| Location | Расширить |
| InventoryLevel | Расширить |
| Customer | Расширить |
| Order | Расширить |
| OrderItem | Расширить |
| User | Сохранить |
| Session | Сохранить |
| Account | Сохранить |
| Verification | Сохранить |
| PlatformMembership | Усилить |
| StoreMembership | Расширить |
| SellerMembership | Сохранить и развивать |

Существующая схема содержит 12 enum и 9 миграций.

Prisma Schema Validation ранее завершилась успешно.

Фактическое состояние удаленных баз не проверялось.
История миграций не является подтверждением их применения.

Не обновлять Prisma без отдельного обоснования.

## 03. Магазины, продавцы и локации

### Store — P0

Основные поля:

- id: постоянный системный идентификатор.
- slug: уникальный адрес магазина.
- name: коммерческое название.
- status: состояние магазина.
- currency: валюта.
- defaultLocale: основной язык.
- locales: доступные языки.
- createdAt, updatedAt.
- Настройки брендинга и коммерческой деятельности.

Целевые состояния Store:

DRAFT, READY, ACTIVE, PAUSED, SUSPENDED, ARCHIVED.

Публичная продажа разрешается только при выполнении
правил готовности магазина и соответствующего канала.

Архивирование не удаляет коммерческую историю.

### Domain — P0

Поля: id, storeId, host, verificationStatus,
verifiedAt, createdAt, updatedAt.

Уникальность нормализованного host.
Домен принадлежит одному магазину.
Публикация пользовательского домена после проверки владения.

### Seller — P0

Поля: id, storeId, type, name, slug, status,
brandId, createdAt, updatedAt.

Типы: HOUSE, BRAND, SHOP, PRIVATE.
Статусы: PENDING, ACTIVE, PAUSED, BLOCKED.

HOUSE создается при создании магазина.
Seller не является сотрудником магазина.

Уникальность: storeId + slug.
Составная связь с Product по storeId и sellerId.

PRIVATE разрешен только для PRELOVED.
Существующие ограничения продуктовых направлений сохраняются.

### Location — P0

Поля: id, storeId, code, name, type, status,
sellsOnline, address, createdAt, updatedAt.

Уникальность: storeId + code.

Локация представляет физический магазин,
склад или другую разрешенную точку хранения.

Недоступная локация исключается из новых продаж.
Существующие обязательства должны быть обработаны отдельно.

### StoreChannel — P0

Поля: id, storeId, channel, status,
enabledAt, disabledAt, updatedAt.

Уникальность: storeId + channel.

Каналы:

- STOREFRONT.
- OUTLET_MARKETPLACE.
- POS.

Подключение канала не создает отдельные остатки.

## 04. Пользователи, сотрудники и полномочия

Better Auth остается системой персональной авторизации.

Существующие User, Session, Account и Verification сохраняются.

### PlatformMembership — P0

Поля: userId, role, status, createdAt, updatedAt.

Роли платформы: OWNER, ADMIN.

Привилегированный доступ ограничивается полномочиями.
Критические действия обязательно журналируются.

### StoreMembership — P0

Поля: id, userId, storeId, role, status,
createdAt, updatedAt, revokedAt.

Роли: OWNER, MANAGER, STAFF.

Уникальность: userId + storeId.

OWNER управляет магазином в пределах бизнес-правил.
MANAGER получает делегированные полномочия.
STAFF выполняет разрешенные операционные задачи.

Нельзя удалить или деактивировать последнего владельца.
Нельзя самостоятельно повысить собственные полномочия.

### SellerMembership — P1

Существующая модель сохраняется.

Поля: userId, sellerId, storeId, role, status.

Составная связь с Seller обязательна.

### MembershipPermission — P0

Поля: id, storeId, membershipId, permissionCode,
grantedBy, createdAt.

Уникальность: membershipId + permissionCode.

Каталог разрешений определяется серверным кодом.
Роль не заменяет проверку конкретной операции.

### LocationAssignment — P0

Поля: id, storeId, membershipId, locationId, createdAt.

Уникальность: membershipId + locationId.

Назначение разрешено только внутри одного Store.

### StoreInvitation — P0

Поля: id, storeId, emailNormalized, role,
tokenHash, expiresAt, acceptedAt, revokedAt, invitedBy.

Токен одноразовый, хранится в защищенном виде.
При принятии приглашения полномочия проверяются повторно.

### AuditLog — P0

Поля: id, storeId при применимости, actorUserId,
action, entityType, entityId, operationId,
safeMetadata, createdAt.

Журнал фиксирует критические операции.
Пароли, секреты и лишние персональные данные не записываются.

Существующий StaffUser не удаляется до проверки зависимостей.
Legacy Basic Auth выводится только после проверки маршрутов.

## 05. Товары, варианты и классификаторы

### Product — P0

Поля: id, storeId, sellerId, slug, line,
status, title, description, categoryId, brandId,
condition, optionNames, optionValues,
createdAt, updatedAt.

Существующие локализованные JSON-поля сохраняются.

Направления: NEW, OUTLET, PRELOVED.
Состояния: DRAFT, ACTIVE, ARCHIVED.

Уникальность адреса товара внутри магазина.
Проверка принадлежности Seller, Category, Brand и Collection.

### ProductVariant — P0

Поля: id, storeId, productId, sku,
normalizedSku, optionKey, options, status,
price, compareAtPrice, compareAtPriceType,
compareAtPriceSince, position, createdAt, updatedAt.

Уникальность: storeId + normalizedSku.
Уникальность комбинации: productId + optionKey.

optionKey строится из нормализованных характеристик.
Порядок ключей не должен создавать дубликаты вариантов.

Вариант имеет постоянный системный идентификатор.
Изменение названия или SKU не изменяет системный ID.

### Category — P0

Поля: id, storeId, slug, name, position,
marketplaceCategoryId.

Уникальность: storeId + slug.

### Brand — P0

Поля: id, storeId, slug, name, logoUrl,
marketplaceBrandId.

Уникальность: storeId + slug.

### Collection — P0

Поля: id, storeId, slug, name, position,
настройки существующей витрины.

Уникальность: storeId + slug.

Связи коллекций с товарами ограничены одним Store.

### MarketplaceCategory — P0

Поля: id, parentId, code, localizedName, status.

Общая классификация категорий платформы.
Не заменяет индивидуальные категории магазинов.

### MarketplaceBrand — P0

Поля: id, normalizedName, displayName, status.

Объединяет подтвержденные соответствия брендов.
Совпадение названий не является достаточным доказательством.

### ProductMedia — P0

Поля: id, storeId, productId, variantId при необходимости,
storageKey, mediaType, position, altText,
rightsMetadata, createdAt.

Проверка принадлежности товара и варианта.
Проверка допустимого типа и размера файлов.
Существующие изображения сохраняются при переходе.

## 06. SKU, штрихкоды и QR

### ProductIdentifier — P0

Поля: id, storeId, variantId, type, namespace,
value, normalizedValue, status, createdAt.

Типы идентификаторов:

- GTIN.
- EAN.
- UPC.
- INTERNAL_BARCODE.
- INTERNAL_QR.
- SUPPLIER_CODE.
- EXTERNAL_POS_CODE.

Системный ID не заменяется штрихкодом.

SKU уникален внутри Store.
Один вариант может иметь несколько идентификаторов.

Одинаковый заводской GTIN может существовать
в разных магазинах.

Внутри магазина неоднозначный идентификатор
не должен приводить к автоматическому выбору товара.

Правила уникальности учитывают тип и namespace.
Конфликт идентификаторов требует проверки.

Существующие заводские штрихкоды переиспользуются.
Фиктивные заводские GTIN не генерируются.

Внутренний QR не содержит секретных данных.

Печать этикеток входит в P0.

### SerializedItem — P1

Поля: id, storeId, variantId, serialCode,
locationId, status, createdAt.

Уникальность: storeId + serialCode.

Используется при необходимости индивидуального учета.
Не требуется для каждой единицы обычного ассортимента.

## 07. Импорт и цифровизация ассортимента

### ImportJob — P0

Поля: id, storeId, actorUserId, sourceType,
fileHash, idempotencyKey, status, totalRows,
validRows, invalidRows, createdAt, completedAt.

Уникальность: storeId + idempotencyKey.

### ImportRow — P0

Поля: id, storeId, jobId, rowNumber,
normalizedData, validationErrors, status,
productId, variantId.

Уникальность: jobId + rowNumber.

Процесс:

1. Загрузка CSV или Excel.
2. Проверка формата.
3. Нормализация значений.
4. Поиск существующих товаров.
5. Обнаружение конфликтов.
6. Предварительный просмотр.
7. Подтверждение пользователем.
8. Контролируемое применение.
9. Итоговый отчет.

Повторный импорт не создает дубликаты.
Частичные ошибки отображаются явно.
Импорт остатков использует Inventory Engine.
Импорт цен использует Pricing Engine.

Мобильное сканирование — P1.
AI-распознавание товаров — P2.
RFID — P2.

## 08. Цены, скидки и история

Все денежные значения хранятся целыми числами.
Для CHF используются раппены.

Цены для покупателей включают применимые налоги.

### PriceHistory — P0

Поля: id, storeId, variantId, currency,
previousPrice, newPrice, effectiveAt,
actorUserId, reason, operationId, createdAt.

История изменений не перезаписывается.
Изменение цены и запись истории атомарны.

### PriceEvidence — P0

Поля: id, storeId, variantId, evidenceType,
referencePrice, currency, sourceReference,
validFrom, validUntil, verifiedAt,
verifiedBy, status.

Сравнительная цена требует подтверждения.
Недействительная сравнительная цена скрывается.

Типы сравнения:

- OUR_PREVIOUS.
- MANUFACTURER_RRP.

Швейцарские правила сравнительных цен
применяются согласно утвержденным бизнес-правилам.
Перед коммерческим запуском необходима юридическая проверка.

Outlet-товар может продаваться без сравнительной цены.

### Promotion — P1

Поля: id, storeId, name, type, status,
startsAt, endsAt, conditions, benefit.

Правила совместимости скидок определяются централизованно.

P0:

- Единый серверный расчет.
- Проверка денежных значений.
- История цен.
- Проверка сравнительных цен.
- Фиксация цены и налогов в заказе.
- Повторная проверка перед оплатой.

P1: массовые цены, акции, купоны, налоговые категории.
P2: AI-рекомендации с подтверждением человеком.

## 09. Публикация, каталог и поиск

### ProductPublication — P0

Поля: id, storeId, productId, channel,
status, publishedAt, unpublishedAt, updatedAt.

Уникальность: productId + channel.

Публичная видимость требует:

- Активного магазина.
- Разрешенного канала.
- Допустимого статуса Seller.
- Активного Product.
- Разрешенной публикации.
- Соблюдения правил продуктового направления.

Наличие товара проверяется отдельно.
Политика показа распроданных товаров настраивается.

### CatalogProjection — P0

Производная модель чтения.

Предлагаемые поля:

- storeId, productId, variantId, channel.
- Нормализованные категории и бренды.
- Локализованные поисковые данные.
- Актуальная допустимая цена.
- Действительная скидка.
- Доступность варианта.
- Версия источника.
- updatedAt.

Проекция не является источником финансовых
или складских операций.

Обновление проекции должно быть надежным.
Устаревшая проекция не разрешает продажу.
Перед заказом проверяются первичные данные.

Три области поиска:

1. Store Catalog — один магазин.
2. Outlet Marketplace — разрешенные публичные товары.
3. Business Search — защищенные данные своего магазина.

Требования:

- Серверная фильтрация.
- Серверная сортировка.
- Cursor Pagination.
- Стабильный порядок выдачи.
- Фильтрация совместимых характеристик одного варианта.
- Поиск сотрудников по SKU и штрихкодам.
- Согласованные результаты и счетчики фильтров.
- Отсутствие искусственного ограничения ассортимента.

PostgreSQL Full Text Search — P0.
pg_trgm — P1 после проверки доступности.
Внешний поисковый движок — P2 при необходимости.
AI Visual Search — P2.

Целевые показатели:

- Первый магазин: 1000+ SKU.
- Тест масштабирования: 100000+ SKU.
- p95 запроса каталога: не более 300 мс.
- p95 поискового запроса: не более 500 мс.

Показатели являются целями, а не измеренными результатами.
Профиль нагрузки определяется отдельно.

## 10. Остатки и складские операции

### InventoryLevel — P0

Поля: id, storeId, variantId, locationId,
physical, reserved, committed, unavailable,
version, updatedAt.

Уникальность: storeId + variantId + locationId.

Формула:

available = physical - reserved - committed - unavailable.

Все компоненты неотрицательны.
Сумма reserved, committed и unavailable
не превышает physical.

available является вычисляемым значением
или строго согласованной производной величиной.

Ожидаемые поступления учитываются отдельно.

### InventoryMovement — P0

Поля: id, storeId, operationId, variantId,
locationId, movementType, physicalDelta,
reservedDelta, committedDelta, unavailableDelta,
reason, actorUserId, createdAt.

Журнал движений неизменяемый.
Исправление выполняется компенсирующей операцией.

### InventoryOperation — P0

Поля: id, storeId, operationType, idempotencyKey,
requestHash, status, createdAt, completedAt.

Уникальность: storeId + operationType + idempotencyKey.

Повтор ключа с другим содержанием отклоняется.

### InventoryReconciliation — P0

Поля: id, storeId, locationId, variantId,
expectedQuantity, observedQuantity,
difference, status, detectedAt, resolvedAt.

Расхождение не исправляется скрытым изменением остатка.

### StockReceipt — P0

Поля: id, storeId, locationId, reference,
status, actorUserId, receivedAt, createdAt.

### StockReceiptItem — P0

Поля: id, storeId, receiptId, variantId, quantity.

Количество положительное.
Подтверждение приемки создает складское движение.

### Stocktake — P1

Поля: id, storeId, locationId, status,
startedAt, completedAt, actorUserId.

### StocktakeItem — P1

Поля: id, storeId, stocktakeId, variantId,
expectedQuantity, countedQuantity, difference.

Подтверждение расхождения выполняется отдельной операцией.

### StockTransfer — P1

Поля: id, storeId, sourceLocationId,
targetLocationId, status, createdAt, completedAt.

Исходная и целевая локации различаются.
Обе принадлежат одному Store.

### StockTransferItem — P1

Поля: id, storeId, transferId, variantId, quantity.

Товар в пути учитывается отдельно.
Перемещение не создает дополнительный физический запас.

## 11. Резервирование и конкурентные продажи

### StockReservation — P0

Поля: id, storeId, orderId, status,
expiresAt, operationId, createdAt, updatedAt.

Предлагаемые состояния:

ACTIVE, COMMITTED, RELEASED, EXPIRED, CONSUMED.

Точные переходы определяются при реализации.

### ReservationAllocation — P0

Поля: id, storeId, reservationId, orderItemId,
variantId, locationId, quantity, status.

Каждый резерв привязан к исходной локации.
Освобождение возвращает доступность в той же локации.

Основные операции:

- Reserve: увеличение reserved.
- Release: уменьшение reserved.
- Commit: перевод reserved в committed.
- Fulfill: уменьшение committed и physical.
- Return: приемка с проверкой состояния товара.
- Adjustment: корректировка с обязательной причиной.

Все изменения остатков и журнал выполняются атомарно.

Стратегия конкурентного доступа:

- Условные атомарные обновления.
- Блокировки необходимых строк.
- Единый порядок блокировок.
- Ограниченные повторы конфликтующих транзакций.
- Полный откат при ошибке.
- Idempotency для повторных запросов.

Serializable применяется обоснованно,
а не автоматически ко всем операциям.

Истечение TTL не должно освобождать товар,
если платежная сессия еще может завершиться успешно.

Необходим независимый механизм восстановления резервов.
Поздний платеж обнаруживается и безопасно обрабатывается.

Точные TTL и политика поздних платежей требуют согласования.

## 12. Клиенты и персональные данные

### Customer — P0

Поля: id, storeId, emailNormalized, name,
phone при необходимости, createdAt, updatedAt.

Уникальность email внутри Store согласно
утвержденной политике идентификации клиента.

Клиентские данные разных магазинов не объединяются
автоматически по совпадению email.

### CustomerIdentity — P0

Поля: id, storeId, customerId, userId,
verifiedAt, createdAt.

Связь с аккаунтом создается после проверки личности.
Совпадение непроверенного email не дает доступ к заказам.

### CustomerAddress — P0

Поля: id, storeId, customerId, type,
addressData, createdAt, updatedAt.

Исторический адрес заказа сохраняется отдельно.

Покупки без обязательной регистрации поддерживаются.
Доступ к гостевому заказу защищается ограниченным
по назначению механизмом подтверждения.

Политики хранения и удаления персональных данных
определяются отдельно с учетом законодательства.

## 13. Заказы и комплектация

### Order — P0

Поля: id, storeId, number, customerId,
channel, status, currency, subtotal,
discountTotal, shippingTotal, taxTotal, total,
billingSnapshot, shippingSnapshot,
idempotencyKey, createdAt, updatedAt.

Уникальность: storeId + number.
Уникальность ключа создания заказа внутри Store.

Исторические суммы не пересчитываются
по текущим настройкам магазина.

### OrderItem — P0

Поля: id, storeId, orderId, variantId,
titleSnapshot, skuSnapshot, optionsSnapshot,
quantity, unitPrice, discountAmount,
taxRateSnapshot, taxAmount, lineTotal.

Количество положительное.
Денежные значения проверяются сервером.
История сохраняется при архивировании товара.

### OrderStatusHistory — P0

Поля: id, storeId, orderId, previousStatus,
newStatus, reason, actorUserId, operationId, createdAt.

### Fulfillment — P0

Поля: id, storeId, orderId, locationId,
status, assignedTo, createdAt, completedAt.

### FulfillmentItem — P0

Поля: id, storeId, fulfillmentId,
orderItemId, allocationId, quantity.

Количество не превышает разрешенный объем выполнения.

Группы статусов:

Order:
PENDING, CONFIRMED, COMPLETED, CANCELLED.

Fulfillment:
PENDING, PICKING, READY, PARTIAL, FULFILLED, CANCELLED.

Частичное выполнение и отправления — P1.

Изменение статуса выполняется через бизнес-операцию.
Произвольное изменение финансовых статусов запрещено.

## 14. Платежи и финансовая сверка

### Payment — P0

Поля: id, storeId, orderId, provider,
providerAccountRef, currency, amount,
status, mode, createdAt, updatedAt.

Payment:
UNPAID, PROCESSING, PAID, FAILED,
PARTIALLY_REFUNDED, REFUNDED.

Статусы являются проектным каталогом.
Состояние оплаты заказа определяется
подтвержденными платежными операциями.

### PaymentAttempt — P0

Поля: id, storeId, paymentId, providerSessionRef,
providerPaymentRef, idempotencyKey, status,
expiresAt, createdAt.

Уникальность внешних идентификаторов
учитывает провайдера, аккаунт и режим.

### PaymentEvent — P0

Поля: id, storeId при подтвержденной принадлежности,
provider, providerAccountRef, providerEventId,
mode, eventType, processingStatus,
safePayload, receivedAt, processedAt.

Уникальность события в области провайдера и аккаунта.
Подпись проверяется до доверенной обработки.
Повторное событие не создает повторную операцию.

### PaymentReconciliation — P0

Поля: id, storeId, paymentId, expectedAmount,
providerAmount, currency, status,
difference, checkedAt, resolvedAt.

Сверка обнаруживает неподтвержденные
и противоречивые финансовые операции.

Платежные требования:

- Проверка суммы и валюты.
- Проверка принадлежности Store.
- Проверка внешнего платежного идентификатора.
- Защита от повторных платежных сессий.
- Разделение Test и Live.
- Запрет фиктивной оплаты в коммерческой Production.
- Безопасное завершение платежной сессии перед освобождением.
- Восстановление после сбоев.
- Обработка поздних платежей.
- Отсутствие произвольной установки PAID.

Первый пилот использует Stripe Test Mode.

Реальные платежи подключаются отдельно.
Платформа не хранит данные банковских карт.

## 15. Доставка и возвраты

### Shipment — P1

Поля: id, storeId, fulfillmentId, carrier,
trackingNumber, status, shippedAt, deliveredAt.

Delivery:
PENDING, SHIPPED, DELIVERED, FAILED, RETURNED.

### Return — P0

Поля: id, storeId, orderId, status,
reason, requestedAt, receivedAt, completedAt.

Return:
REQUESTED, APPROVED, RECEIVED,
INSPECTED, COMPLETED, REJECTED.

### ReturnItem — P0

Поля: id, storeId, returnId, orderItemId,
quantity, condition, disposition, locationId.

Количество ограничено фактически переданным товаром
с учетом предыдущих возвратов.

Поврежденный товар не поступает автоматически
в доступный для продажи остаток.

### Refund — P0

Поля: id, storeId, paymentId, returnId при применимости,
amount, currency, status, reason,
providerRefundRef, idempotencyKey, createdAt.

Refund:
PENDING, PROCESSING, SUCCEEDED, FAILED, CANCELLED.

Сумма возвратов не превышает подтвержденную оплату.
Учитываются также незавершенные операции возврата.
Проверка выполняется конкурентно безопасным способом.

Возврат товара и возврат денег учитываются независимо.

### CommercialDocument — P1

Поля: id, storeId, orderId, documentType,
number, version, storageKey, createdAt.

Документы не изменяют исторические суммы заказа.
Обязательные по закону документы должны быть готовы
до соответствующего коммерческого запуска.

### Notification — P1

Поля: id, storeId, orderId, type, channel,
status, idempotencyKey, createdAt, sentAt.

Повторная обработка не создает дублирующее уведомление.

## 16. Интеграции с POS

### IntegrationEvent — P1

Поля: id, storeId, integrationId,
eventType, entityId, operationId,
payload, status, attempts, nextAttemptAt, createdAt.

Надежная доставка событий.
Повторная обработка идемпотентна.

При использовании transactional outbox
событие записывается вместе с основной операцией.

### ExternalStockMapping — P1

Поля: id, storeId, integrationId,
externalVariantId, variantId, locationId, status.

Уникальность внешнего идентификатора
в области соответствующей интеграции.

Режимы POS:

1. Собственный POS с единым Inventory Engine.
2. Внешний POS с синхронным подтверждением остатка.
3. Внешний POS с периодической синхронизацией.

Отсутствие двойных продаж является обязательной целью
для первых двух режимов при выполнении протокола.

Для периодической синхронизации такая гарантия невозможна.

Необходимы мониторинг задержек, сверка
и политика обработки расхождений.

### MarketplaceOrder — P2

Поля: id, customerIdentityId, currency,
status, createdAt.

Объединяет отдельные заказы магазинов.
Не отменяет их финансовую изоляцию.

### Commission — P2

Поля: id, storeId, orderId, currency,
amount, calculationSnapshot, status.

### Settlement — P2

Поля: id, storeId, providerReference,
currency, amount, status, createdAt.

Stripe Connect рассматривается как возможное решение.
Коммерческая и юридическая модель не утверждена.
Платформа не принимает на себя хранение средств партнеров
без соответствующей законной инфраструктуры.

## 17. Связи, ограничения и индексы

Все коммерческие сущности принадлежат Store,
кроме явно определенных глобальных сущностей.

Составные внешние ключи предотвращают
связи между коммерческими данными разных магазинов.

Критические связи:

- Product -> Seller, Category, Brand.
- ProductVariant -> Product.
- ProductIdentifier -> ProductVariant.
- ProductMedia -> Product / ProductVariant.
- ProductPublication -> Product.
- InventoryLevel -> ProductVariant / Location.
- ReservationAllocation -> Reservation / Variant / Location.
- Order -> Customer.
- OrderItem -> Order / ProductVariant.
- Payment -> Order.
- Refund -> Payment.
- Fulfillment -> Order / Location.
- ReturnItem -> Return / OrderItem.

Связи с историческими сущностями проектируются так,
чтобы архивирование не разрушало коммерческую историю.

Основные уникальные ключи:

- Store.slug.
- Domain.host.
- Seller: storeId + slug.
- Category: storeId + slug.
- Brand: storeId + slug.
- Collection: storeId + slug.
- Product: storeId + slug.
- ProductVariant: storeId + normalizedSku.
- ProductVariant: productId + optionKey.
- InventoryLevel: storeId + variantId + locationId.
- StoreMembership: userId + storeId.
- ProductPublication: productId + channel.
- Order: storeId + number.

CHECK-ограничения:

- Неотрицательные остатки.
- Неотрицательные денежные значения.
- Положительные количества операций.
- Согласованность складских состояний.
- Допустимые сочетания полей.
- Сохранение существующих правил Product.line.

Межстрочные бизнес-инварианты обеспечиваются
транзакциями и соответствующими ограничениями.

Целевые индексы:

- Product: storeId, line, status, createdAt, id.
- ProductVariant: storeId, normalizedSku.
- ProductIdentifier: storeId, namespace, normalizedValue.
- ProductPublication: storeId, channel, status.
- InventoryLevel: storeId, locationId, variantId.
- InventoryMovement: storeId, variantId, createdAt.
- StockReservation: status, expiresAt.
- Order: storeId, status, createdAt.
- Payment: storeId, status, createdAt.
- PaymentEvent: processingStatus, receivedAt.
- AuditLog: storeId, createdAt.
- IntegrationEvent: status, nextAttemptAt.

Окончательные индексы определяются по реальным запросам
и EXPLAIN ANALYZE в безопасной тестовой среде.

Избыточные индексы не добавляются автоматически.

## 18. Безопасность и изоляция магазинов

Обязательные принципы:

1. Принадлежность коммерческих данных Store.
2. Составные внешние ключи.
3. Уникальные бизнес-идентификаторы.
4. CHECK-ограничения критических значений.
5. Запрет отрицательных остатков.
6. Транзакционная целостность.
7. Idempotency.
8. Обоснованные индексы.
9. Защита коммерческой истории.
10. Минимальные полномочия базы данных.
11. Явный список разрешенных тестовых баз.
12. Защита destructive-команд.
13. Контролируемые миграции.
14. Резервное копирование и проверка восстановления.
15. Журналирование критических изменений.

Каждая защищенная серверная операция проверяет:

- Личность.
- Активность полномочий.
- Принадлежность Store.
- Разрешение на конкретное действие.
- Назначенную локацию при необходимости.
- Допустимость бизнес-перехода.

Публичный Marketplace получает только разрешенные
публичные данные.

Закрытые остатки, закупочные данные, клиенты,
финансовые операции и сотрудники не раскрываются.

Row-Level Security рассматривается дополнительно.
Необходима проверка совместимости с Prisma,
пулом соединений и транзакциями.

RLS не считается реализованной защитой.

## 19. Стратегия миграций

Среды:

- Local DEV.
- Isolated Test DB.
- Neon DEV.
- Vercel Preview.
- Production.

Каждая среда имеет собственные настройки и доступы.

Миграционная стратегия:

1. Expand.
2. Migrate.
3. Validate.
4. Switch.
5. Contract.

Перед переносом:

- Проверить целевую среду.
- Проверить резервное копирование.
- Проверить возможность восстановления.
- Определить исходные контрольные показатели.
- Проверить существующие конфликты данных.

После переноса:

- Проверить количество записей.
- Проверить связи.
- Проверить уникальность SKU.
- Проверить остатки.
- Проверить заказы и финансовые суммы.
- Проверить доступность существующих витрин.
- Проверить отсутствие межмагазинных связей.

Особые правила:

- Не изменять ранее примененные миграции.
- Не запускать seed на коммерческой базе.
- Не выполнять db push в Production.
- Не выполнять migrate reset в Production.
- Не запускать миграции автоматически при сборке.
- Не удалять legacy-модели без проверки зависимостей.
- Не выдумывать историю старых складских операций.

При переходе со старых остатков необходимо определить
корректное начальное состояние и отдельно проверить
существующие незавершенные заказы.

Старый quantity нельзя автоматически считать physical
без учета прежнего механизма резервирования.

Для новых тестовых и миграционных команд
необходима явная проверка разрешенной целевой среды.

Production изменяется только после согласования.

## 20. Приоритеты реализации P0/P1/P2

P0 — обязательное ядро:

- Store, Domain, Seller, Location.
- StoreChannel.
- Авторизация и управление полномочиями.
- Product и ProductVariant.
- Идентификаторы и печать этикеток.
- ProductMedia.
- Общие классификаторы.
- Импорт CSV/Excel.
- История цен и подтверждение скидок.
- Управление публикациями.
- Масштабируемый каталог и поиск.
- Inventory Engine.
- Резервы и распределение по локациям.
- Приемка и сверка остатков.
- Customer и безопасная идентификация.
- Order и OrderItem.
- Payment и платежные события.
- Fulfillment.
- Return и Refund.
- Аудит.
- Изоляция данных.
- Тестовая инфраструктура.

P1 — коммерческое развитие:

- Расширенные полномочия Seller.
- Мобильное сканирование.
- Индивидуальный учет вещей.
- Акции и купоны.
- Массовое управление ценами.
- Поиск с опечатками.
- Инвентаризация.
- Перемещения.
- POS-интеграции.
- Частичная комплектация.
- Доставка и отслеживание.
- Коммерческие документы.
- Уведомления.

P2 — масштабирование платформы:

- AI-цифровизация.
- RFID.
- AI-рекомендации цен.
- AI-прогнозирование спроса.
- AI Visual Search.
- Внешний поиск при необходимости.
- Общая корзина нескольких магазинов.
- MarketplaceOrder.
- Commission.
- Settlement.

Приоритет модели не отменяет обязательных требований
закона, безопасности или коммерческой готовности.

P0-пилот не означает готовность к реальным платежам.

## 21. Критерии приемки

Товарное ядро:

- 1000+ SKU первого магазина.
- Отсутствие дубликатов при повторном импорте.
- Уникальность SKU внутри Store.
- Корректность совместимых вариантов при фильтрации.
- Отсутствие утечек закрытых товаров.
- Единые цены и доступность во всех каналах.
- Проверка тестового каталога из 100000+ SKU.

Складское ядро:

- 100 конкурентных запросов на последнюю единицу:
  только одна успешная продажа.
- 100 повторов одного ключа:
  только одна соответствующая операция.
- Одновременная синхронная онлайн- и офлайн-продажа:
  отсутствие двойной продажи.
- Отмена неоплаченного заказа:
  безопасное освобождение резерва.
- Истечение резерва:
  безопасная обработка платежной сессии.
- Резерв из нескольких локаций:
  точное освобождение исходных распределений.
- Ошибка транзакции:
  полный откат.
- Отрицательный остаток:
  операция отклонена.
- Чужой Store:
  доступ запрещен.
- Повторное событие оплаты:
  отсутствие повторного списания.
- Поврежденный возврат:
  отсутствие автоматической доступности.
- Ручная корректировка:
  обязательная причина и журнал.

Финансовое ядро:

- Повторный запрос не создает второй заказ.
- Повторный webhook не создает второй платеж.
- Неверная сумма или валюта отклоняется.
- Поздний платеж обнаруживается.
- Чужой заказ недоступен.
- Превышение суммы возврата отклоняется.
- Тестовые платежи запрещены в коммерческом Production.
- Отсутствие необъясненных расхождений сверки.

Quality Gate:

1. Prisma Schema Validation.
2. TypeScript Typecheck.
3. ESLint.
4. Unit Tests.
5. Database Integration Tests.
6. Tenant Isolation Tests.
7. Concurrency Tests.
8. Payment Safety Tests.
9. Playwright E2E Tests.
10. Responsive Layout Tests.
11. Accessibility Tests.
12. Performance Tests.
13. Security and Dependency Checks.
14. Production Build.
15. Migration Safety Review.

Адаптивность:

360, 390, 768, 1024, 1280, 1440, 1920 px.

Целевой стандарт доступности: WCAG 2.2 AA.

Все показатели являются требованиями приемки.
Они не считаются достигнутыми до проведения проверок.

## 22. Открытые архитектурные вопросы

До реализации необходимо уточнить:

- Точные типы и nullable-поля новых моделей.
- Полную матрицу переходов статусов.
- Каталог разрешений сотрудников.
- Правила назначения сотрудников локациям.
- Политику нормализации SKU и идентификаторов.
- Разрешение неоднозначных штрихкодов.
- Правила сопоставления глобальных классификаторов.
- Физическую реализацию CatalogProjection.
- Допустимую задержку обновления проекции.
- Точные TTL резервов.
- Политику поздних платежей.
- Стратегию повторов конфликтующих транзакций.
- Порядок миграции существующих остатков.
- Обработку существующих незавершенных заказов.
- Поддержку конкретных внешних POS.
- Доступность PostgreSQL-расширений в Neon.
- Применимость Row-Level Security.
- Политику хранения персональных данных.
- Правила налогов и сравнительных цен.
- Требования к коммерческим документам.
- Юридическую модель Marketplace.
- Платежную модель партнеров.
- Профиль нагрузочного тестирования.
- Политику резервного копирования и восстановления.

Открытые вопросы не разрешаются временными обходами.

Текущий документ не является исполняемой Prisma-схемой.
Он определяет согласованное направление проектирования.

Запрещено применять миграции на основании одного
этого документа без отдельной проверки реализации.

Конец документа.

## Appendix A — Shipping and international commerce

### Scope

The following six model specifications extend
the approved data architecture.

They are conceptual specifications, not an
executable Prisma schema or migration.

P0 supports configurable domestic shipping
for the Swiss pilot.

P1 extends the same architecture to international
shipping, pickup and carrier integrations.

P2 introduces multi-currency commerce.

### ShippingZone — P0

Purpose: store-specific shipping geography.

Fields:

- id
- storeId
- code
- name
- status
- priority
- createdAt
- updatedAt

Constraints:

- Unique storeId and code.
- Tenant-scoped access.
- Explicit activation.
- Deterministic zone resolution.
- No ambiguous overlapping active rules.
- International zones disabled until approved.

### ShippingZoneDestination — P0

Purpose: destination matching within a zone.

Fields:

- id
- storeId
- shippingZoneId
- countryCode
- regionCode
- postalCodePattern
- createdAt
- updatedAt

Constraints:

- ISO 3166-1 alpha-2 country codes.
- Country-specific postal code validation.
- Composite tenant-safe zone relation.
- Explicit handling of overlapping destinations.
- Unsupported destinations rejected at checkout.
- Swiss destinations enabled for the pilot.

### ShippingMethod — P0

Purpose: store-specific fulfillment options.

Fields:

- id
- storeId
- code
- type
- localizedName
- localizedDescription
- carrierCode
- locationId
- status
- createdAt
- updatedAt

Method types:

- POSTAL
- PICKUP
- LOCAL_DELIVERY

P0 enables basic domestic postal delivery.

Pickup and local delivery are reserved for P1
activation after operational validation.

Constraints:

- Unique storeId and code.
- Store-scoped location relation.
- Only active and supported methods selectable.
- Carrier credentials stored separately.
- No secrets in shipping method records.

### ShippingRate — P0

Purpose: deterministic delivery pricing.

Fields:

- id
- storeId
- shippingZoneId
- shippingMethodId
- currency
- amount
- freeShippingThreshold
- minimumOrderAmount
- maximumOrderAmount
- minimumWeightGrams
- maximumWeightGrams
- estimatedDaysMin
- estimatedDaysMax
- validFrom
- validUntil
- status
- createdAt
- updatedAt

Constraints:

- Monetary amounts use integer minor units.
- Amounts cannot be negative.
- Currency must match supported order currency.
- Tenant-safe zone and method relations.
- Non-overlapping effective pricing rules.
- Server-side calculation before payment.
- Explicit customer confirmation of price changes.
- Historical delivery price preserved in Order.

Weight-based and advanced international
pricing are activated in P1.

### ProductCustomsData — P1

Purpose: verified customs information for
internationally shipped products.

Fields:

- id
- storeId
- variantId
- countryOfOrigin
- hsCode
- customsDescription
- netWeightGrams
- grossWeightGrams
- verificationStatus
- verifiedByUserId
- verifiedAt
- createdAt
- updatedAt

Constraints:

- Tenant-safe variant relation.
- Unique storeId and variantId.
- Positive verified weight where required.
- Country of origin must not be inferred
  from brand nationality.
- Customs classification must be validated.
- No automatic unverified customs declarations.
- Incomplete required data blocks international
  publication or checkout for affected goods.

### ShipmentCustomsData — P1

Purpose: preserve customs information used
for a specific international shipment.

Fields:

- id
- storeId
- shipmentId
- destinationCountryCode
- originCountryCode
- declarationCurrency
- declaredGoodsValue
- deliveryTermsCode
- dutiesResponsibility
- customsItemsSnapshot
- declarationReference
- documentStorageKey
- status
- createdAt
- updatedAt

Constraints:

- Tenant-safe shipment relation.
- Unique storeId and shipmentId.
- Immutable submitted declaration snapshot.
- Declared values must reflect verified
  commercial and customs requirements.
- No arbitrary zero-value declarations.
- Duties responsibility disclosed before payment.
- Restricted access to customs documents.
- Corrections recorded with audit history.

### Order integration

The existing proposed Order model retains
shippingTotal and shippingSnapshot.

The shipping snapshot must preserve:

- Selected shipping method.
- Destination country.
- Applicable shipping zone.
- Rate and currency.
- Applied free-shipping condition.
- Delivery estimate, when verified.
- Customer-visible commercial terms.
- Duties responsibility for international orders.

Historical orders must not change when a store
updates shipping configuration.

### International activation requirements

International shipping must remain disabled
until the relevant requirements are verified:

1. Supported destination.
2. Carrier availability.
3. Shipping price.
4. Applicable tax treatment.
5. Customs classification and origin.
6. Product restrictions.
7. Import duties responsibility.
8. Required commercial documents.
9. International return conditions.
10. Store authorization.

CHF remains the pilot order currency.

International shipping in CHF is supported
conceptually in P1.

Multi-currency commerce remains P2.

Tax rates, customs duties and carrier conditions
must be verified before commercial activation.

### Compatibility and migration

Existing Store.shippingFlat and
Store.freeShippingFrom values must be preserved
during the future migration.

Migration follows Expand-Migrate-Validate-
Switch-Contract.

No existing order history may be recalculated.

No existing NEW or PRELOVED behavior may
change unintentionally.

No executable schema changes are authorized
by this documentation amendment.

### Priority reconciliation

BR-097 remains P1 for expanded delivery,
pickup and shipment tracking.

Basic domestic shipping configuration is P0.

BR-098 remains P1 for automated notifications
and documents.

P0 operational tasks and order status views
are derived from authoritative business data.

Shipment and Notification remain P1.

The P0 pilot must not depend on the availability
of an external notification provider.

### Model register amendment

Previous model specifications: 64.

Additional shipping specifications: 6.

Total model specifications: 70.

This amendment does not authorize database
migration or implementation.

## Supplement 2026-12-19 — Outlet center, inventory authority, implementation baseline

Status: PROPOSED unless marked otherwise. Decisions:
ADR-INDEX-024…026, OPEN-009. The count of 70 model
specifications is unchanged: candidates below are not
added to it until a separate ADR accepts them.

### Three independent axes (ADR-INDEX-024, ACCEPTED concept)

| Axis | Where it lives | Example |
|---|---|---|
| Product direction | Product.line (NEW, OUTLET, PRELOVED) | An outlet item |
| Publication channel | StoreChannel, ProductPublication (§03, §09) | Shown in OUTLET_MARKETPLACE |
| Center participation | Location (physical shop) | The shop is inside a given outlet center |

Rules:

- Center participation never grants publication; a product
  is public only under the §09 publication rules.
- Center participation never changes Store isolation,
  ownership, prices or stock.
- Pilot: one center configuration without a new table
  (ADR-INDEX-024). Candidates for the extension ADR:
  Center (id, slug, name, status, branding, locales),
  CenterLocation (centerId, locationId, status, joinedAt,
  leftAt; unique centerId + locationId), Domain with a
  verified center target, center staff scope.

### Location — proposed additions (ADR-INDEX-026)

- inventoryAuthority: NATIVE, EXTERNAL_SYNC,
  EXTERNAL_PERIODIC (05-integrations.md §05 modes A/B/C).
- Exactly one authority per Location; change only through
  an audited operation with reconciliation.
- Availability evidence per variant and Location: source,
  source timestamp, last synchronization result, open
  conflict (05-integrations.md, Supplement 2026-12-19).
  It may live in InventoryLevel or ExternalStockMapping;
  the choice is made in implementation review.

### Store.kind — implemented on a development branch

- Store.status (DRAFT, READY, ACTIVE, PAUSED, SUSPENDED,
  ARCHIVED) and Store.kind (DEMO, COMMERCIAL) exist on
  feature/outlet-foundation (OUT-1, commit 3124251,
  migration 20261216195035_store_status_kind; defaults
  DRAFT and DEMO). Not in Production.
- Routing does not yet enforce them
  (src/lib/tenant.ts findStore/getStore):
  ROAD-FOUND-05, ROAD-FOUND-12.

### Customer and User — current state

- Implemented: Customer per Store (storeId + email),
  global Better Auth User with CustomerProfile and
  addresses. There is no link between them.
- Target remains §12: CustomerIdentity links a Store
  Customer to a User only after verification. Matching
  unverified e-mails never grants access to orders.
- Decision on mapping existing guest Customers: OPEN-003.

### Implementation baseline (read-only review 2026-12-19)

Schema on integration/out-ui-01-auth: 26 models, 19 enums,
17 migrations (Production: 15). Implemented or partially
implemented among the 70 specifications: Store, Domain
(without verification fields), Seller, Location (without
code, status, address), PlatformMembership,
StoreMembership, SellerMembership, AuditLog (OUT-2, not
accepted), Product, ProductVariant (no unique SKU per
Store, TECH-11), Category, Brand, Collection,
InventoryLevel, Customer, CustomerAddress (as
CustomerProfile addresses), Order, OrderItem.

Not implemented: StoreChannel, ProductPublication,
CatalogProjection, MembershipPermission,
LocationAssignment, StoreInvitation, ProductIdentifier,
ProductMedia, ImportJob, ImportRow, PriceHistory,
PriceEvidence, InventoryMovement, InventoryOperation,
StockReservation, ReservationAllocation,
CustomerIdentity, OrderStatusHistory, Fulfillment,
Payment, PaymentAttempt, PaymentEvent,
PaymentReconciliation, Return, Refund, shipping models,
and all P1/P2 models.

Legacy: StaffUser (pre-membership staff model) is no
longer used by the admin, which relies on Better Auth
sessions and memberships (TECH-15).

### Boundary and future cross-store operations

Store and platform responsibilities: ADR-INDEX-029. Every
order remains a Store order; the P2 MarketplaceOrder,
Commission and Settlement specifications (§16) group Store
orders and never replace them. Shared views keep no copy
of Store prices, stock or orders.

This supplement does not authorize migrations or
implementation.
