# Sunrise Bakery Management System (SBMS)

A web application for Sunrise Bakery's internal operations. It replaces paper forms and spreadsheets for products, ingredients, suppliers, production, customer orders, counter sales and reports.

Systems Development group project, module UFCF7S-30-2.

Built with Next.js 15 (TypeScript), MySQL 8, Prisma and shadcn/ui.

## Run it

You need Node.js 20 or newer and MySQL 8 (MariaDB 10.6+ also works).

1. Create an empty database: `CREATE DATABASE sbms;`
2. Copy `.env.example` to `.env` and put your MySQL user and password in `DATABASE_URL`.
3. Run:

```bash
npm install
npm run setup     # creates the tables and loads the sample data
npm run dev       # then open http://localhost:3000
```

`npm run db:seed` puts the sample data back at any time.

## Demo accounts

Every account uses the password `Bakery@123`. These accounts are for local demonstration only.

| Username | Role | Starts on | Can do |
|---|---|---|---|
| `admin` | Administrator | Dashboard | Everything, plus user accounts, system settings and the audit log |
| `manager` | Bakery Manager | Dashboard | Products and prices, suppliers, recipes, production plans, stock, orders (including cancelling), sales, reports |
| `baker` | Production Staff | Production | View plans and recipes, start batches, record output, ingredient usage and waste, confirm order items prepared |
| `sales` | Sales Staff | Counter Sales | Counter sales, product availability, create orders and update their status |
| `inventory` | Inventory Staff | Ingredients and Suppliers | Ingredients, deliveries, expiry, stock adjustments |
| `customer` | Customer | Customer shop | Browse products, place standard or special orders, view own order status |

## Where things are

```
prisma/schema.prisma       database design (19 tables)
prisma/migrations/         SQL that creates the tables
prisma/seed.ts             sample data: 45 simulated days of bakery activity
src/middleware.ts          sends visitors without a session to the sign-in page
src/lib/auth.ts            sessions and the role permission table
src/lib/db.ts              database client and reference numbers
src/lib/utils.ts           formatting, dates, labels
src/services/              the business rules, one class per area
  AdminService.ts            users, sign-in, settings, audit log
  ProductService.ts          catalogue, prices, finished-product stock
  InventoryService.ts        suppliers, ingredients, deliveries, batches, ingredient stock
  ProductionService.ts       recipes, plans, batches
  OrderService.ts            customer orders and special orders
  SalesService.ts            counter sales
  ReportService.ts           dashboard and report queries
src/app/actions.ts         server actions: every form goes through here to a service
src/app/(staff)/           staff screens, one page per screen
src/app/shop/              customer area
src/app/login, register    sign-in and customer registration
src/components/            sidebar, shared form parts, shared layout parts
src/components/ui/         shadcn/ui components
tests/                     business-rule tests and the browser check
docs/                      PROJECT_SUMMARY.md, briefs, diagrams, screenshots, reports
```

## Tests

```bash
npm run lint && npm run typecheck
npm test                       # 28 business-rule tests (needs an empty database called sbms_test)
python tests/ui_check.py       # 12 browser checks and the report screenshots (app must be running)
```

`npm test` uses the database `sbms_test` with the same user as `.env`. To use another one, set `TEST_DATABASE_URL`. See the top of `tests/ui_check.py` for how to run the browser check.

## Documents

- `docs/PROJECT_SUMMARY.md` explains the whole project in plain language.
- `docs/report/SBMS_Group_Report.docx` is the group report. Yellow highlights mark what the group still has to fill in.
- `docs/report/Individual_Report_Shayaan.docx` is the individual report draft.
- `docs/diagrams/build.py` and `docs/report/build_report.py` regenerate the diagrams and the report.

No real payments are processed. Prices are shown in MVR.
