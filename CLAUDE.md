# CLAUDE.md

Guidance for Claude (and other AI coding tools) working in this repository.
Read `RULES.md` before changing anything: it is the rulebook for this project.

## What this project is

The Sunrise Bakery Management System (SBMS), a university Systems Development group project (module UFCF7S-30-2).
It is an internal web system for a bakery: products, ingredients, suppliers, production batches, customer orders,
counter sales and reports, for six roles (Administrator, Bakery Manager, Production Staff, Sales Staff,
Inventory Staff, Customer).

The case study in `docs/brief/Case_Study.docx` is the source of truth for scope. A plain-language guide to the
whole project is in `docs/PROJECT_SUMMARY.md`.

## Stack

Next.js 15 (App Router, server components, server actions), React 19, TypeScript, MySQL 8 (MariaDB 10.6+ works),
Prisma 6, shadcn/ui on Tailwind CSS 4, zod 4, bcryptjs, jose, Sonner. Tests: Vitest 3 and Playwright (Python).

## Commands

```bash
npm install
npm run setup        # apply migrations and load sample data (needs .env, see .env.example)
npm run dev          # http://localhost:3000
npm run lint
npm run typecheck
npm test             # business-rule tests; needs an empty MySQL database called sbms_test
npm run db:seed      # reset the sample data
npm run db:reset     # drop and recreate the database from the migrations
python tests/ui_check.py           # browser check + report screenshots (app must be running; reseed afterwards)
python docs/diagrams/build.py      # regenerate every diagram from the schema and the services
python docs/report/build_report.py # regenerate the group report from the template
```

Demo accounts (local only): `admin`, `manager`, `baker`, `sales`, `inventory`, `customer`, password `Bakery@123`.

## Where things are

```
prisma/schema.prisma      19 tables (17 from the case study + audit_logs + system_settings)
prisma/seed.ts            45 simulated days of bakery activity; checks stock consistency before writing
src/middleware.ts         redirects requests without a session cookie to /login
src/lib/auth.ts           sessions, PERMISSIONS (role matrix), can(), assertCan(), requireUser(), HOME
src/lib/db.ts             Prisma client, Tx type, nextReference()
src/lib/utils.ts          RuleError, ActionResult, money/qty/date helpers, status labels
src/services/             all business rules, one class per area:
  AdminService              users, sign-in, settings, audit()
  ProductService            catalogue, prices, availability(), changeStock()
  InventoryService          suppliers, ingredients, deliveries, batches, consume(), usable(), alerts()
  ProductionService         recipes, estimate(), planBatch(), startBatch(), completeBatch()
  OrderService              orders, TRANSITIONS, setPrepared(), changeStatus(), cancel()
  SalesService              recordSale()
  ReportService             dashboard and the nine reports (read-only)
src/app/actions.ts        every server action; each passes form data to one service method
src/app/(staff)/          one page.tsx per staff screen (+ production/[id], orders/[id])
src/app/shop/page.tsx     customer area
src/app/login, register, denied
src/components/forms.tsx  ActionForm, FormSheet, FormField, ActionButton, LineItems, Reveal, OrderFields
src/components/layout.tsx PageHeader, TabLinks, FilterBar, StatusBadge, Pager, EmptyRow, Stat, Section
src/components/app-sidebar.tsx
src/components/ui/        shadcn/ui components (generated; do not restyle)
tests/business-rules.test.ts   TC-01 to TC-28
tests/ui_check.py              UI-01 to UI-12
docs/                     briefs, diagrams, screenshots, report builders, PROJECT_SUMMARY.md
```

## How a change flows

Page (server component) renders the screen and checks the role with `requireUser(permission)`.
A form component posts to a server action in `src/app/actions.ts`.
The action gets the signed-in user and calls one service method.
The service method calls `assertCan`, validates input with zod, and makes every change inside one
`prisma.$transaction`. Business-rule failures are thrown as `RuleError` with a message the user can read.

## Things that are easy to get wrong

- Stock changes only through `InventoryService.consume()` / `addBatch()` (ingredients) and
  `ProductService.changeStock()` (products). Each writes a `stock_movements` row. Never update a quantity directly.
- Expired ingredient batches are not usable for production (`InventoryService.usable()`); batches are used
  earliest expiry first.
- A customer order takes product stock when it becomes Ready for Collection, and returns it if cancelled.
- Date-only columns (delivery, expiry, production date) are UTC midnight. Use `parseDate`, `today`, `isoDate`.
- Money is `Decimal(10,2)`, quantities are `Decimal(12,3)`. Totals are always calculated on the server.
- TC-01 to TC-06 are fixed to the six scenarios in the report template. New tests start at TC-29.
- `docs/report/*.docx` are generated. Change the builder scripts, not the Word files.
