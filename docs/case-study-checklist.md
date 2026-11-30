# Case study checklist

Each requirement from the SBMS case study, where it is in the app, and the automated test that checks it (`tests/e2e/tests.py`, 47 tests).

## System users

| Case study | In the app | Tests |
|---|---|---|
| Administrator: user accounts, roles, system settings, consolidated reports | Users, System settings, Audit log, all Reports | TC-42, TC-43, TC-46, TC-47 |
| Bakery Manager: products, suppliers, production plans, stock levels, business reports | Dashboard, Products, Suppliers, Production → Plan, Ingredients (adjustments), Reports | TC-01, TC-10, TC-11, TC-27 |
| Production Staff: view plans, record batch quantities, ingredient usage, waste | Production (start and finalise batches), Recipes (read only) | TC-21 to TC-25, TC-28 |
| Sales Staff: counter sales, product availability, customer orders | Counter sales, Products (availability), Customer orders | TC-31 to TC-36 |
| Inventory Staff: deliveries, stock, expiry dates, stock adjustments | Deliveries, Ingredients (expiry tab, adjustments), Suppliers | TC-14 to TC-19 |
| Customer (where enabled): browse, special orders, order status | Customer shop, switched on or off in System settings | TC-38 to TC-42 |

## Requirements and business rules

| Case study | In the app | Tests |
|---|---|---|
| Product: unique code, name, category, description, price, active/inactive | Product form and catalogue; unique index on `products.code` | TC-09, TC-10, TC-13 |
| Ingredient: unique identifier, unit, current quantity, reorder level, supplier | Ingredient form; unique `ingredients.code` | TC-14 |
| Stock changes only through deliveries, production use or authorised adjustments | `lib/stock.ts`; every change writes a `stock_movements` row | TC-17, TC-19, TC-23 |
| Batches and expiry dates; identify expired and nearly expired | `ingredient_batches`; Expiry tab, dashboard and report | TC-15, TC-43 |
| Production batch: product, planned, actual, date, responsible staff, status | `production_batches`; statuses Planned, In progress, Completed | TC-27, TC-28 |
| Recipe for a standard quantity; estimate needs for a planned batch | Recipes; live estimate on Plan production | TC-21 |
| Can't finalise when ingredients are unavailable; warning shown | Red warning on the batch; server refuses to finalise | TC-21, TC-22 |
| Damaged or wasted quantities; reports comparing planned with actual output, and waste | Finalise form; Production and Wastage reports | TC-23, TC-24 |
| Order: unique reference, order date, collection date/time, items, quantities, total, status | Order form and order page | TC-31 |
| Special orders: instructions, size, flavour, design notes, collection details | Special order section of the order form | TC-30, TC-39 |
| Not Ready for Collection until preparation confirmed | Status rule in `lib/orders.ts` | TC-32, TC-34 |
| Counter sales and quantities; availability updated (configured stock tracking) | Counter sales screen; per-product "Track finished stock" | TC-36, TC-37 |
| Warn when ingredient stock reaches or falls below reorder level | Alerts on dashboard and ingredients; sidebar badge | TC-14 |
| Only authorised users change prices, adjust stock, cancel orders, see admin reports | Permission matrix in `lib/permissions.ts`, checked on the server | TC-05, TC-06, TC-20, TC-33 |

## GUI sections

| Case study | In the app |
|---|---|
| 1. Product catalogue: list with availability; add, update, deactivate, search | Products |
| 2. Ingredient and supplier management: deliveries, batches, expiry, warnings, stock movement history | Ingredients, Deliveries, Suppliers |
| 3. Production planning and batch recording | Production, Plan production, batch page |
| 4. Customer orders and special requests; status flow | Customer orders; customer shop |
| 5. Counter sales: total from current prices, date and staff recorded, stock updated, payment method for reports | Counter sales, Sales history |
| 6. Manager dashboard and reports: daily and monthly sales, best sellers, pending orders, stock levels, near expiry, production, wastage, supplier deliveries; filter by date, category and status | Dashboard, Reports (8 tabs) |

## Non-functional requirements

| Case study | In the app | Tests |
|---|---|---|
| Security: password hashing, role-based access control | bcrypt; signed session cookie; permission checks on every page and action | TC-03 to TC-07 |
| Data validation: negative prices, invalid quantities, impossible dates, incomplete orders | Zod schemas on the server; browser checks as well | TC-08, TC-16, TC-18, TC-26, TC-29, TC-30 |
| Data integrity: keys, unique constraints, transactions | Prisma schema and migration; `prisma.$transaction` for stock and orders | TC-09, TC-37 |
| Usability: clear navigation, status labels, helpful errors | shadcn/ui sidebar, status badges with text, inline errors and toasts | all |
| Maintainability: classes and modules | `src/lib` (business rules), `src/app/actions` (commands), `src/components` | — |
| Reliability: stock movement and order history; no partial updates | `stock_movements`, order history; transactions | TC-24, TC-37 |
| Performance: searching and filtering without delay | Indexed columns; search on products, ingredients, orders | TC-12 |
| Auditability: stock adjustments, cancellations, price changes with user and time | Audit log | TC-11, TC-19, TC-35, TC-47 |

## Removed because the case study doesn't ask for them

CSV export and print buttons on reports; product waste write-off outside production (waste is recorded when a batch is finalised); a separate "dispose expired batch" button (use a stock adjustment); cancelling production batches; production notes, recipe instructions and delivery notes; the 24-hour notice and opening-hours rules on customer orders; "overdue" and "getting low" labels; dashboards for roles other than manager and administrator; the permission matrix on the Users page; extra audit entries for actions the case study doesn't list.

## Added because the case study asks for it

System settings for the administrator: customer access on or off, and the near-expiry warning period.
