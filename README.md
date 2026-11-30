# Sunrise Bakery Management System (SBMS)

A web application for Sunrise Bakery that replaces paper forms and spreadsheets for products, ingredients, suppliers, production, customer orders, counter sales and reports.

Built with **Next.js 15 (App Router, TypeScript)**, **MySQL 8** and **Prisma ORM**, styled with Tailwind CSS.

---

## 1. Requirements

| Software | Version |
|---|---|
| Node.js | 20 or newer (tested on 22) |
| MySQL | 8.0 or newer (MariaDB 10.6+ also works) |
| npm | comes with Node.js |

## 2. Setup (first time)

```bash
# 1. Install the packages
npm install

# 2. Create an empty database in MySQL
mysql -u root -p -e "CREATE DATABASE sbms CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"

# 3. Copy the settings file and edit it
cp .env.example .env
#    DATABASE_URL="mysql://USER:PASSWORD@localhost:3306/sbms"
#    SESSION_SECRET="any long random text, at least 32 characters"

# 4. Create the tables and load the sample data
npm run setup

# 5. Start the app
npm run dev          # development, http://localhost:3000
# or
npm run build && npm start   # production mode
```

To reset the database to the sample data at any time, run `npm run db:seed`.

## 3. Demo accounts

All accounts use the password **`Bakery@123`**.

| Username | Role | What they can do |
|---|---|---|
| `admin` | Administrator | Everything, plus user accounts, roles and the audit log |
| `manager` | Bakery Manager | Products and prices, suppliers, recipes, production plans, stock, orders, reports |
| `baker` | Production Staff | View plans and recipes, record batch output, ingredient use and waste |
| `sales` | Sales Staff | Counter sales, product availability, customer orders |
| `inventory` | Inventory Staff | Deliveries, ingredient stock, expiry dates, stock adjustments |
| `customer` | Customer | Browse products, place (special) orders, track order status |

New customers can register themselves at `/register`.

## 4. Main features

- **Role-based access control:** every page and every server action checks a permission from one matrix (`src/lib/permissions.ts`).
- **Product catalogue:** unique product codes, categories, price, active/inactive status, search and filters. Price changes are audited.
- **Ingredients and suppliers:** units, reorder levels and suppliers. Deliveries are recorded as batches with expiry dates, and every stock change is logged.
- **Low-stock and near-expiry warnings** appear on the dashboard, the ingredient list and the sidebar badge.
- **Recipes and production planning:** recipes scale to the planned quantity, the system estimates ingredient needs and highlights shortages, and a batch **cannot be finalised** while stock is short. Ingredients are used first-expiry-first-out, and expired batches are skipped.
- **Customer orders and special cake requests:** status flow Received → Confirmed → In Preparation → Ready for Collection → Collected / Cancelled. An order **cannot be marked Ready** until preparation is confirmed, and only managers can cancel.
- **Counter sales:** a point-of-sale screen. Totals use current database prices and stock is reduced in the same transaction.
- **Manager dashboard and reports:** daily and monthly sales, best sellers, pending orders, stock levels, near expiry, production (planned vs actual), wastage and deliveries. Reports can be filtered, exported to CSV and printed.
- **Audit log:** price changes, stock adjustments, cancellations, user changes and more, each with the user and the time.

## 5. Project structure

```
prisma/
  schema.prisma        database design (18 tables)
  migrations/          SQL that creates the tables
  seed.ts              realistic sample data
src/
  middleware.ts        sends visitors without a valid session to /login
  lib/                 business logic
    permissions.ts     role → permission matrix
    auth.ts, session.ts  login sessions (signed JWT in an httpOnly cookie)
    stock.ts           stock movements, FEFO batch use, requirement estimates
    orders.ts          order rules and status transitions
    reports.ts         report queries
    audit.ts           audit-log writer
  app/
    (auth)/            login and registration
    (staff)/           staff screens (dashboard, products, ingredients, …)
    shop/              customer portal
    actions/           server actions (validated with Zod, run in transactions)
  components/          shared UI (forms, tables, charts)
```

## 6. Testing

The automated browser tests (41 test cases) and screenshots were run with Playwright against the seeded database. The test cases and their results are listed in the project report (Chapter 6).

## 7. Notes

- Currency is shown as MVR. To change it, edit `CURRENCY` in `src/lib/format.ts`.
- No real payments are processed. The payment method is recorded for reporting only, as the case study requires.
