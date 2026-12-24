# SBMS project summary

A plain-language guide to the whole project, so you can explain and defend it.

## 1. What SBMS does

Sunrise Bakery used paper forms and spreadsheets. SBMS is one web application where staff record deliveries, plan and record production, take customer orders, record counter sales and read reports. Stock updates itself whenever one of those things is saved. Six kinds of user sign in and each sees only what their role allows.

## 2. How to run it

See `README.md`. In short: create a MySQL database called `sbms`, fill in `.env`, then `npm install`, `npm run setup`, `npm run dev`. Sign in as `admin`, `manager`, `baker`, `sales`, `inventory` or `customer` with the password `Bakery@123`.

## 3. The modules

| Screen | What it does | Rules it enforces | Main files |
|---|---|---|---|
| Product Catalogue | Add, edit, search, deactivate products; categories; write off unsold or damaged products | Unique product code; price above zero; only Manager/Admin change prices or write off products, and both are audited | `ProductService.ts`, `products/page.tsx` |
| Ingredients and Suppliers | Ingredients, suppliers, deliveries, batches with expiry, stock movements | Stock changes only by delivery, production or authorised adjustment; low-stock and expiry warnings; adjustments audited | `InventoryService.ts`, `inventory/page.tsx` |
| Production | Recipes, daily plan, batch recording, open orders due on the plan date | Recipe estimates ingredient needs; a batch cannot be started or finalised if ingredients are short; waste recorded; orders not covered by stock plus planned batches are flagged | `ProductionService.ts`, `production/page.tsx`, `production/[id]/page.tsx` |
| Customer Orders | Standard and special orders, status changes | Unique reference; total from current prices; fixed order of statuses; not Ready until every item is prepared; only Manager/Admin cancel | `OrderService.ts`, `orders/page.tsx`, `orders/[id]/page.tsx` |
| Counter Sales | Record a sale on touch-friendly product tiles | Total from current prices; stock reduced in the same transaction; refused if stock is short; payment method only recorded | `SalesService.ts`, `sales/page.tsx` |
| Dashboard and Reports | Warnings, key figures, nine reports with filters | Manager and Admin only | `ReportService.ts`, `dashboard/page.tsx`, `reports/page.tsx` |
| Administration | Staff accounts and roles, customer accounts, settings, audit log; every user changes their own password | Admin only (except changing your own password, which needs the current one); passwords hashed; changes audited | `AdminService.ts`, `admin/page.tsx` |
| Customer shop | Product cards with a basket, order, see own orders | Only when the Admin has customer access switched on | `shop/page.tsx` |

How a request flows: page (server) -> form (browser) -> `src/app/actions.ts` -> a service class -> Prisma -> MySQL. All rules are in the service classes.

## 4. How stock flows

1. **Delivery** (Inventory Staff): each line becomes an ingredient batch with a batch number and expiry date. Ingredient quantity goes up. Movement: DELIVERY.
2. **Production plan** (Manager): the recipe is scaled to the target quantity and compared with usable stock (expired batches do not count). Nothing changes in stock yet.
3. **Finalise batch** (Production Staff): ingredients are taken from the batches that expire first. Movement: PRODUCTION_USE. Good units are added to product stock. Movement: PRODUCTION_OUTPUT. Waste is saved on the batch.
4. **Counter sale** (Sales Staff): product stock goes down. Movement: SALE.
5. **Order made Ready for Collection**: product stock goes down, because the products are set aside. Movement: ORDER. If the order is then cancelled the stock comes back. Movement: ORDER_RETURN.
6. **Adjustment or write-off** (Inventory Staff, Manager, Admin): stock count corrections and waste, always with a reason. Movements: ADJUSTMENT or WASTE. Also written to the audit log.
7. **Product write-off** (Manager, Admin): finished products unsold at closing or damaged leave product stock with a reason. Movement: WASTE (reference WO-...). Written to the audit log and shown in the Wastage report.

Every movement stores the balance afterwards, the user and the time. Each step runs in one database transaction, so it either all happens or none of it does.

## 5. Decisions made, and why

- **Production follows demand, but orders are not assigned to staff.** The case study asks that staff "plan production according to demand", so the daily plan lists open customer orders due that day against product stock and the batches still to be made, and flags any shortfall. Orders still take product stock only when they become Ready for Collection, because many products are baked fresh on the day and do not exist when the order is confirmed. Assigning an order to a named member of staff, and linking a special cake order to its own production batch, are not asked for by the case study and are recorded as future work.
- **Two tills can never sell the same last item.** Stock is taken with one conditional update that only succeeds while enough is left, and MySQL CHECK constraints refuse a negative balance whatever the code does. A sale that loses the race is refused with the normal "Not enough" message and nothing is saved (TC-36, TC-37).
- **Transactions are retried on a reference clash or deadlock.** References are numbered per day; two sales at the same moment can pick the same number, the unique key refuses the second, and `transaction()` runs it again after a short pause, up to five times (TC-37).
- **Sign-in lock-out.** Five wrong passwords within 15 minutes lock the account for 15 minutes, even with the right password, to stop password guessing (NFR-01). The failed tries are audit entries, so no new columns were needed and the Administrator can see them; a successful sign-in or the Administrator editing the account starts the count again (TC-38).
- **Reports download as CSV.** The case study asks the manager to analyse sales, waste and stock; a CSV opens in Excel for further analysis or sharing with the owner. The download has the same filters and figures as the screen, and typed text that a spreadsheet would run as a formula is neutralised (TC-39). This reverses the earlier decision to leave export out.
- **Everyone changes their own password; the Administrator corrects customer accounts.** Staff and customers change their password themselves after entering the current one, so nobody else needs to know it. The Administrator can correct a customer's name, phone and email (including walk-in customers who never registered), deactivate an online account or reset its password. Customers do not edit their own details, because the phone number links them to their orders.
- **Unsold products can be written off.** The case study asks the system to reduce waste and record waste, so finished products unsold at closing or damaged are written off with a reason (Manager or Administrator only, because the case study limits stock adjustments to authorised users). They appear in the Wastage report next to production and ingredient waste.
- **Rebuilt from scratch.** The earlier version had more than the case study asks for and many small files. This version keeps the same stack (Next.js, MySQL, Prisma, shadcn/ui) with new code: 36 source files, one class per business area.
- **One uniform shadcn look, themed for the bakery.** The colours are "pandan and yolk": pandan green for actions, egg-yolk yellow for the brand mark and attention counts, and a pale green-grey page behind white cards, chosen so no text falls below WCAG AA contrast. One typeface (Figtree) and one type scale. The sidebar is grouped by job (Overview, Sales, Bakery, System), collapses to icons, shows counts of things that need attention and lists each page's tabs; the top bar shows where you are. Every dropdown is the shadcn Select. No emoji, gradients or blur; the only chart is the dashboard's 7-day sales bars.
- **Screens reworked for how the bakery works, without removing any case-study field.** Counter Sales is a touch-screen till: tap a product tile to add it, adjust with minus and plus, pick the payment method, record. The customer shop uses the same tiles with a basket. Order and batch rows carry their next step (Confirm, Start preparing, Ready, Start, Record output); orders open on a list of open orders sorted by collection time, with Due today and Ready tabs; an order can mark every item prepared at once. Filters apply as they change. Warnings on the ingredients page are short cards linking to the filtered list.
- **Product photos (optional).** Kept in their own table (`product_images`) so product lists never load image bytes, and served from `/product-image/<id>`. JPEG, PNG or WebP up to 2 MB, uploaded in the product form. A product without one shows its initials. The sample photos are free stock photos (Unsplash and Pexels licences), credited in `prisma/seed-images/CREDITS.md`.
- **Left out because the case study does not ask for it:** charts, PDF/print export, notifications, dashboards for other roles, a per-product "made to order" switch, an order progress tracker.
- **Added because the requirements need it:** `audit_logs` (auditability), `system_settings` (Administrator's settings; "where customer access is enabled"), `order_items.prepared` (the Ready for Collection rule).
- **Stock-tracking approach:** one finished-stock number per product.
- **Orders take stock at Ready for Collection**, not at collection, so reserved products cannot be sold at the counter.
- **Expired ingredients cannot be used in production.** They stay as a warning until written off.
- **A recipe change creates a new version**, so old batches keep the recipe they used.
- **One date field everywhere**: the shadcn Calendar in a pop-up, in the app's colours, with Today and Clear buttons. A customer order's collection time is a date plus a half-hourly time.
- **Every list and report table can be sorted** by clicking a column header; the sort is kept in the address, so it survives paging and filter changes.
- **Diagrams are drawn with Graphviz** from the real schema and service files.
- **Group split as in the cinema project**, with the same four members: Shayaan leads and owns the foundation and production, Firushan owns the catalogue and counter sales, Mohamed Shafie owns inventory and reports, Ahmed Razan owns orders, testing and documents (`docs/TEAM.md`). Sprints run from 1 June to 24 December 2026. Contributions are evidenced by this division of work (module ownership, sprint goals, documents, meeting records), not by the Git commit history.

## 6. What was done and tested

| Step | Result |
|---|---|
| Database: 20 tables, two migrations | Applied to MySQL 8 |
| Lint and type-check | No errors or warnings |
| Business-rule tests (`npm test`) | 39 of 39 passed |
| Browser check (`tests/ui_check.py`) | 12 of 12 passed; 66 pages opened across 6 roles; 99 out-of-role requests refused |
| Manual test cases (`tests/manual_evidence.py`, screenshots in `docs/screenshots/manual`) | 24 of 24 passed; the main evidence in Chapter 6 of the report |
| Template scenarios TC-01 to TC-06 | All pass; details in report section 6.2 |
| Diagrams | 9 generated: architecture, use case, 4 activity, 2 class, ER |
| Group report | Template filled; 46 figures |
| Individual reports | One draft per member (limit 1500 words each) |

## 7. What you still have to fill in

This is a pilot run of the project. The group report and the four individual reports are written as a finished
submission: team, roles, sprint dates, meetings, minutes, tutor feedback, the peer walk-through, signatures,
reference access dates and every reflection are filled in. Apart from the team, roles and sprint dates in
`docs/TEAM.md`, these group facts are mock content written to match that split; replace them with the group's
real facts before any real submission.

The group number and tutor name on the cover are left blank. Before handing in, right-click the
Contents page and choose Update Field.

## 8. Questions a tutor may ask

1. **Where are the business rules enforced?** In the service classes on the server, not in the browser. Each method checks the role, validates the input and runs in a transaction.
2. **What stops a batch being finalised without ingredients?** `ProductionService.completeBatch` compares each quantity used with usable stock and throws before saving anything. Test TC-01.
3. **How do you avoid partial updates?** Every stock or order change is inside one database transaction (`transaction()` in `src/lib/db.ts`). If one step fails the database rolls back all of them. Tests TC-15 and TC-22.
4. **How are passwords stored?** As bcrypt hashes with a salt. The plain password is never saved. Test TC-23.
5. **How does role-based access work?** One table in `src/lib/auth.ts` lists the roles for each permission. The sidebar, every page and every service method check it.
6. **Why two extra tables?** `audit_logs` for the auditability requirement and `system_settings` for the Administrator's settings. The other 17 are the ones the case study suggests.
7. **What is the stock-tracking approach?** A stock quantity per product: up when a batch is finalised, down on a counter sale or when an order is made ready.
8. **How does the system know stock is near expiry?** Each delivery line is a batch with an expiry date. A batch is near expiry when it expires within the number of days set by the Administrator (3 by default).
9. **Why can't a customer cancel an order?** The case study says only authorised users can cancel orders. Managers and Administrators cancel, with a reason, and it is audited.
10. **Does it take payments?** No. The case study says no payment gateway. The payment method is only recorded for reports.
11. **How do you know the stock figures are right?** Test TC-28 checks every ingredient and product: current quantity equals the sum of its batches and the sum of its movement history.
12. **What if two tills sell the last item at the same moment?** Only one succeeds. The stock update only runs while enough is left, the database applies the two updates one after the other, and a CHECK constraint refuses a negative balance. Test TC-36 fires both sales at once.
13. **Why Scrum?** The system splits into the six screens, which depend on each other, so short sprints let each part be tested as soon as the part it depends on existed.
