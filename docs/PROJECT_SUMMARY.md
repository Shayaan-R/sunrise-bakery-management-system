# SBMS project summary

A plain-language guide to the whole project, so you can explain and defend it.

## 1. What SBMS does

Sunrise Bakery used paper forms and spreadsheets. SBMS is one web application where staff record deliveries, plan and record production, take customer orders, record counter sales and read reports. Stock updates itself whenever one of those things is saved. Six kinds of user sign in and each sees only what their role allows.

## 2. How to run it

See `README.md`. In short: create a MySQL database called `sbms`, fill in `.env`, then `npm install`, `npm run setup`, `npm run dev`. Sign in as `admin`, `manager`, `baker`, `sales`, `inventory` or `customer` with the password `Bakery@123`.

## 3. The modules

| Screen | What it does | Rules it enforces | Main files |
|---|---|---|---|
| Product Catalogue | Add, edit, search, deactivate products; categories | Unique product code; price above zero; only Manager/Admin change prices, and the change is audited | `ProductService.ts`, `products/page.tsx` |
| Ingredients and Suppliers | Ingredients, suppliers, deliveries, batches with expiry, stock movements | Stock changes only by delivery, production or authorised adjustment; low-stock and expiry warnings; adjustments audited | `InventoryService.ts`, `inventory/page.tsx` |
| Production | Recipes, daily plan, batch recording | Recipe estimates ingredient needs; a batch cannot be started or finalised if ingredients are short; waste recorded | `ProductionService.ts`, `production/page.tsx`, `production/[id]/page.tsx` |
| Customer Orders | Standard and special orders, status changes | Unique reference; total from current prices; fixed order of statuses; not Ready until every item is prepared; only Manager/Admin cancel | `OrderService.ts`, `orders/page.tsx`, `orders/[id]/page.tsx` |
| Counter Sales | Record a sale | Total from current prices; stock reduced in the same transaction; refused if stock is short; payment method only recorded | `SalesService.ts`, `sales/page.tsx` |
| Dashboard and Reports | Warnings, key figures, nine reports with filters | Manager and Admin only | `ReportService.ts`, `dashboard/page.tsx`, `reports/page.tsx` |
| Administration | Users and roles, settings, audit log | Admin only; passwords hashed | `AdminService.ts`, `admin/page.tsx` |
| Customer shop | Browse, order, see own orders | Only when the Admin has customer access switched on | `shop/page.tsx` |

How a request flows: page (server) -> form (browser) -> `src/app/actions.ts` -> a service class -> Prisma -> MySQL. All rules are in the service classes.

## 4. How stock flows

1. **Delivery** (Inventory Staff): each line becomes an ingredient batch with a batch number and expiry date. Ingredient quantity goes up. Movement: DELIVERY.
2. **Production plan** (Manager): the recipe is scaled to the target quantity and compared with usable stock (expired batches do not count). Nothing changes in stock yet.
3. **Finalise batch** (Production Staff): ingredients are taken from the batches that expire first. Movement: PRODUCTION_USE. Good units are added to product stock. Movement: PRODUCTION_OUTPUT. Waste is saved on the batch.
4. **Counter sale** (Sales Staff): product stock goes down. Movement: SALE.
5. **Order made Ready for Collection**: product stock goes down, because the products are set aside. Movement: ORDER. If the order is then cancelled the stock comes back. Movement: ORDER_RETURN.
6. **Adjustment or write-off** (Inventory Staff, Manager, Admin): stock count corrections and waste, always with a reason. Movements: ADJUSTMENT or WASTE. Also written to the audit log.

Every movement stores the balance afterwards, the user and the time. Each step runs in one database transaction, so it either all happens or none of it does.

## 5. Decisions made, and why

- **Rebuilt from scratch.** The earlier version had more than the case study asks for and many small files. This version keeps the same stack (Next.js, MySQL, Prisma, shadcn/ui) with new code: 33 source files, one class per business area.
- **Plain shadcn look.** No logo, no emoji, no gradients or blur, no charts. Text sidebar, tables, tabs, badges and alerts only.
- **Left out because the case study does not ask for it:** charts, CSV/print export, product images, notifications, dashboards for other roles, a per-product "made to order" switch, an order progress tracker.
- **Added because the requirements need it:** `audit_logs` (auditability), `system_settings` (Administrator's settings; "where customer access is enabled"), `order_items.prepared` (the Ready for Collection rule).
- **Stock-tracking approach:** one finished-stock number per product.
- **Orders take stock at Ready for Collection**, not at collection, so reserved products cannot be sold at the counter.
- **Expired ingredients cannot be used in production.** They stay as a warning until written off.
- **A recipe change creates a new version**, so old batches keep the recipe they used.
- **Date pickers are the browser's own date inputs**, which keeps the code small.
- **Diagrams are drawn with Graphviz** from the real schema and service files.

## 6. What was done and tested

| Step | Result |
|---|---|
| Database: 19 tables, one migration | Applied to MariaDB 10.11 |
| Lint and type-check | No errors or warnings |
| Business-rule tests (`npm test`) | 28 of 28 passed, in UTC and in the Maldives time zone |
| Browser check (`tests/ui_check.py`) | 12 of 12 passed; 64 pages opened across 6 roles; 101 out-of-role requests refused |
| Template scenarios TC-01 to TC-06 | All pass; details in report section 6.2 |
| Diagrams | 9 generated: architecture, use case, 4 activity, 2 class, ER |
| Group report | Template filled; 46 figures |
| Individual report | Draft, about 960 words (limit 1500) |

## 7. What you still have to fill in

Everything highlighted yellow in the two Word files. In the group report:

- Cover: names, IDs, group number, tutor, submission date, institution, logo.
- Member confirmation table and signatures.
- Section 2.3: whether you did a user evaluation.
- Section 3.1: how you ran Scrum (sprint length, roles).
- Section 3.2: each member's real role and tasks.
- Section 3.3: target dates. Section 3.4: risk owners.
- Section 3.5: meetings, task tracking, tutor feedback.
- Section 5.1: your IDE and operating system. Section 5.2: responsible member per module.
- Section 6.1: user-acceptance testing, if any.
- Section 7.2: how work was really shared.
- References: check the style and put in the dates you viewed each page.
- Appendix F (sprint backlog, minutes) and Appendix G (contribution evidence).
- Individual reflective statements for all four members.
- Then right-click the Contents page and choose Update Field.

In the individual report: your name and ID, the meeting facts, and the parts marked for your own reflection. Make the contributions section say exactly what you did yourself.

## 8. Questions a tutor may ask

1. **Where are the business rules enforced?** In the service classes on the server, not in the browser. Each method checks the role, validates the input and runs in a transaction.
2. **What stops a batch being finalised without ingredients?** `ProductionService.completeBatch` compares each quantity used with usable stock and throws before saving anything. Test TC-01.
3. **How do you avoid partial updates?** Every stock or order change is inside `prisma.$transaction`. If one step fails the database rolls back all of them. Tests TC-15 and TC-22.
4. **How are passwords stored?** As bcrypt hashes with a salt. The plain password is never saved. Test TC-23.
5. **How does role-based access work?** One table in `src/lib/auth.ts` lists the roles for each permission. The sidebar, every page and every service method check it.
6. **Why two extra tables?** `audit_logs` for the auditability requirement and `system_settings` for the Administrator's settings. The other 17 are the ones the case study suggests.
7. **What is the stock-tracking approach?** A stock quantity per product: up when a batch is finalised, down on a counter sale or when an order is made ready.
8. **How does the system know stock is near expiry?** Each delivery line is a batch with an expiry date. A batch is near expiry when it expires within the number of days set by the Administrator (3 by default).
9. **Why can't a customer cancel an order?** The case study says only authorised users can cancel orders. Managers and Administrators cancel, with a reason, and it is audited.
10. **Does it take payments?** No. The case study says no payment gateway. The payment method is only recorded for reports.
11. **How do you know the stock figures are right?** Test TC-28 checks every ingredient and product: current quantity equals the sum of its batches and the sum of its movement history.
12. **Why Scrum?** The system splits into the six screens, which depend on each other, so short sprints let each part be tested as soon as the part it depends on existed.
