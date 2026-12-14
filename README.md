# Sunrise Bakery Management System (SBMS)

A web application for Sunrise Bakery's internal operations. It replaces paper forms and spreadsheets for products, ingredients, suppliers, production, customer orders, counter sales and reports.

Systems Development group project, module UFCF7S-30-2.

Built with Next.js 15 (TypeScript), MySQL 8, Prisma and shadcn/ui.

## Run it

### 1. Install the tools

- **Node.js 20 or newer** (includes npm). Check with `node -v` and `npm -v`.
- **MySQL 8** (MariaDB 10.6+ also works). Make sure the MySQL service is running and you know a user and password that can create databases (usually `root`).
- **Git**, to clone the repository.

Open a **new** terminal after installing anything, so it picks up the new `PATH`. If `node` or `mysql` is "not recognised", the program is installed but its folder is not on `PATH`:

- Node installed with a version manager (fnm, nvm) may only work in the terminal where the manager is set up. Either add the manager's default Node folder to `PATH` (for fnm on Windows: `%APPDATA%\fnm\aliases\default`) or install Node from nodejs.org.
- MySQL on Windows: add `C:\Program Files\MySQL\MySQL Server 8.0\bin` to `PATH`, or use the "MySQL 8.0 Command Line Client" from the Start menu instead.

### 2. Create the databases

```bash
mysql -u root -p -e "CREATE DATABASE sbms; CREATE DATABASE sbms_test;"
```

`sbms` holds the application data. `sbms_test` is only used by the automated tests.

### 3. Create `.env`

Copy `.env.example` to `.env` (keep `.env.example`; `.env` is not committed) and fill in your MySQL user and password:

```
DATABASE_URL="mysql://root:YOUR_MYSQL_PASSWORD@localhost:3306/sbms"
SESSION_SECRET="any-long-random-text-of-at-least-32-characters"
```

If the password contains `@ # / : ? % &`, URL-encode those characters (for example `@` becomes `%40`, `#` becomes `%23`).

### 4. Install and start

```bash
npm ci               # installs the exact versions in package-lock.json
npx prisma generate  # builds the database client (see note below)
npm run setup        # creates the 20 tables and loads 45 days of sample data
npm run dev          # then open http://localhost:3000
```

Sign in with one of the demo accounts below. Stop the server with Ctrl+C. `npm run db:seed` puts the sample data back at any time.

Notes:

- **Use `npm ci`, not `npm install`,** so you get the versions the project was built and tested with (Next.js 15, Prisma 6, Vitest 3).
- **Do not run `npm audit fix --force`.** It upgrades to Next.js 16, Prisma 7 and Vitest 5, which break the project. The audit warnings npm prints are expected for a local project.
- `npx prisma generate` normally runs by itself after install. Newer npm versions (11.x) can block install scripts and print "packages have install scripts not yet covered by allowScripts"; running it by hand covers that case and is harmless otherwise.
- The warning "`package.json#prisma` is deprecated" is harmless.

### Troubleshooting

| Message | Cause and fix |
|---|---|
| `P1000: Authentication failed` | Wrong user or password in `DATABASE_URL` in `.env`. |
| `P1001: Can't reach database server` | MySQL is not running. On Windows check the `MySQL80` service in Services. |
| `P1012 ... datasource property url is no longer supported` | Prisma 7 got installed. Run `git checkout -- package.json package-lock.json`, then `npm ci`. |
| `Unknown database 'sbms'` | Step 2 was skipped. |
| `Port 3000 is in use` | Another server is running. Stop it, or use the address Next.js prints. |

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
prisma/schema.prisma       database design (20 tables)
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
npm run lint         # expect no errors
npm run typecheck    # expect no errors
```

### Business-rule tests (35 tests)

The tests run against the separate database `sbms_test`, never the working data. They rebuild and reseed it each run. Tell them how to connect by setting `TEST_DATABASE_URL` (the same user and password as `.env`, but database `sbms_test`):

```powershell
# Windows PowerShell
$env:TEST_DATABASE_URL="mysql://root:YOUR_MYSQL_PASSWORD@localhost:3306/sbms_test"; npm test
```

```bash
# macOS / Linux / Git Bash
TEST_DATABASE_URL="mysql://root:YOUR_MYSQL_PASSWORD@localhost:3306/sbms_test" npm test
```

Expected: `Tests 35 passed (35)`. Without `TEST_DATABASE_URL` the tests try the MySQL user `sbms` with password `sbms`, which fails on most machines with an authentication error and then "No test files found".

### Browser check (optional)

`python tests/ui_check.py` signs in as every role, runs 12 checks and saves the report screenshots. It needs Python with Playwright and the app running; see the top of `tests/ui_check.py`. It overwrites `docs/screenshots/` and changes the sample data, so run `npm run db:seed` afterwards.

## Documents

- `docs/PROJECT_SUMMARY.md` explains the whole project in plain language.
- `docs/report/SBMS_Group_Report.docx` is the group report. Yellow highlights mark what the group still has to fill in.
- `docs/report/Individual_Report_<Name>.docx` are the four individual report drafts, one per member.
- `docs/TEAM.md` lists the members, their roles, the modules each owns and the sprint dates.
- `docs/diagrams/build.py`, `docs/report/build_report.py` and `docs/report/build_individual_report.py` regenerate the diagrams and the reports.

No real payments are processed. Prices are shown in MVR.
