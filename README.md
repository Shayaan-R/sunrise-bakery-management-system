# Sunrise Bakery Management System (SBMS)

A web application for Sunrise Bakery. It replaces paper forms and spreadsheets for products, ingredients, suppliers, production, customer orders, counter sales and reports.

Built with **Next.js 15** (App Router, TypeScript), **MySQL 8** and **Prisma ORM**. The interface uses **shadcn/ui** components with Tailwind CSS.

---

## 1. Requirements

| Software | Version |
|---|---|
| Node.js | 20 or newer |
| MySQL | 8.0 or newer (MariaDB 10.6+ also works) |

## 2. First-time setup

```bash
# 1. Install the packages
npm install

# 2. Create an empty database (MySQL Workbench or the MySQL command line)
#    CREATE DATABASE sbms;

# 3. Settings: copy .env.example to .env, then edit it
#    DATABASE_URL="mysql://root:YOUR_MYSQL_PASSWORD@localhost:3306/sbms"
#    SESSION_SECRET="any long random text, at least 32 characters"

# 4. Create the tables and load the sample data
npm run setup

# 5. Start the app, then open http://localhost:3000
npm run dev
```

**Already set up an older version?** The database design changed, so rebuild it once with `npm run db:reset`. This deletes all data in the `sbms` database, creates the tables again and loads the sample data.

To go back to the sample data at any time, run `npm run db:seed`.

## 3. Demo accounts

Every account uses the password **`Bakery@123`**. The login screen asks for the username.

| Username | Role | Opens on | Can do |
|---|---|---|---|
| `admin` | Administrator | Dashboard | Everything, plus user accounts, system settings and the audit log |
| `manager` | Bakery manager | Dashboard | Products and prices, suppliers, recipes, production plans, stock, orders, reports |
| `baker` | Production staff | Production | View plans and recipes; record output, ingredient use and waste |
| `sales` | Sales staff | Counter sales | Counter sales, product availability, customer orders |
| `inventory` | Inventory staff | Ingredients | Deliveries, ingredient stock, expiry dates, stock adjustments |
| `customer` | Customer | Customer shop | Browse products, place (special) orders, check order status |

Customers can create their own accounts at `/register` while the administrator has customer access turned on.

## 4. What it does

Each feature comes from the case study. `docs/case-study-checklist.md` maps every requirement to the screen that implements it and the test that checks it.

- **Roles and permissions:** each role sees only its own menu items. Every page and every action checks the user's permission on the server.
- **Product catalogue:** unique product codes, categories, prices, active/inactive status, search and filters. Price changes are recorded in the audit log.
- **Ingredients, suppliers and deliveries:** deliveries are recorded as batches with expiry dates, and every stock change is kept in a stock movement history. There are low-stock and near-expiry warnings, and authorised stock adjustments are audited.
- **Production:** recipes give the ingredients for a standard quantity. Plans show the estimated ingredient needs and highlight shortages. A batch can't be finalised while ingredients are short. Ingredients are used in expiry-date order, and waste is recorded.
- **Customer orders:** normal and special cake orders move through Received, Confirmed, In preparation, Ready for collection, then Collected or Cancelled. An order can't be marked Ready until preparation is confirmed. Only managers can cancel.
- **Counter sales:** totals come from current prices, and stock is updated in the same transaction. The payment method is recorded for reports only.
- **Dashboard and reports:** daily and monthly sales, best sellers, pending orders, stock levels, near expiry, production (planned vs actual), wastage and supplier deliveries. Reports filter by date, product category and status.
- **System settings (administrator):** turn customer access on or off, and set the near-expiry warning period.
- **Audit log:** price changes, stock adjustments, order cancellations and order history, each with the user and the time.

## 5. Project structure

```
prisma/
  schema.prisma          database design (19 tables)
  migrations/            SQL that creates the tables
  seed.ts                sample data
src/
  middleware.ts          sends visitors without a valid session to /login
  lib/                   business rules
    permissions.ts       which role can do what
    stock.ts             stock movements, batch use, ingredient estimates
    orders.ts            order rules and status flow
    reports.ts           report queries
    settings.ts          system settings
  app/
    (auth)/              sign in and customer registration
    (staff)/             staff screens
    shop/                customer shop
    actions/             server actions (validated, run in transactions)
  components/            app components (sidebar, forms, charts)
  components/ui/         shadcn/ui components
tests/e2e/               automated browser tests (Playwright)
docs/                    case-study checklist, diagrams and the project report
```

## 6. Tests

`tests/e2e/tests.py` runs 47 test cases through a real browser and checks the database after each one. `tests/e2e/smoke.py` opens every page for every role. See `tests/e2e/README.md` for how to run them.

## 7. Project report

The full report (requirements, design, implementation, testing and evaluation) is in `docs/report/SBMS_Project_Report.docx`.

## 8. Notes

- Prices are shown in MVR. To change the currency, edit `CURRENCY` in `src/lib/format.ts`.
- No real payments are processed, as the case study says.
