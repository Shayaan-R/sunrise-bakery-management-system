# SBMS questions: the simple ones, the tough ones, and how to answer

This file is for the 10 minutes of questions after the demo. It covers what examiners usually ask: what each
technology is, the database, concurrency, database security, the sprints and testing. It also lists the follow-up
questions they are likely to push with.

Every answer has the same parts:

- **Say this**: the short answer. Start with it; often it is enough.
- **Explain more**: the detail if they want it, plain words first, then the technical terms.
- **If they push**: the harder follow-ups and how to answer them.
- **Show**: where it is in the code or the report, if they ask for proof.

**How to answer.** Shayaan chairs: he repeats each question so everyone hears it, then hands it to its owner. Give the
decision, the reason, and where it is. Keep each answer under a minute. If you don't know, say so honestly and offer
to show the code or pass to a teammate. Never guess a number: the key numbers are at the end of this file.

| Topic | Owner |
|---|---|
| Architecture, database design, normalisation, indexes, security, production | Shayaan |
| Catalogue, counter sales, concurrency at the till, roles and permissions | Firushan |
| Stock, batches and expiry, transactions, reports, "what is this tool?" | Mohamed |
| Requirements, Scrum and the sprints, testing, orders, documentation | Ahmed |

---

## Contents

- [Key words in one line each](#key-words-in-one-line-each)
- [Part A: What is each technology?](#part-a-what-is-each-technology) (simple questions)
- [Part B: The database](#part-b-the-database)
- [Part C: Concurrency and transactions](#part-c-concurrency-and-transactions)
- [Part D: Database and application security](#part-d-database-and-application-security)
- [Part E: How the code meets the case study](#part-e-how-the-code-meets-the-case-study)
- [Part F: Scrum and the sprints](#part-f-scrum-and-the-sprints)
- [Part G: Testing](#part-g-testing)
- [Part H: Challenges, limitations and the future](#part-h-challenges-limitations-and-the-future)
- [Key numbers](#key-numbers)

---

## Key words in one line each

Learn these. Examiners like to check that you know what the words mean.

| Word | Plain meaning |
|---|---|
| **Primary key** | The unique ID of each row (`id`). |
| **Foreign key** | A column that points to a row in another table (`sale_items.sale_id` → `sales.id`). The database refuses a pointer to a row that doesn't exist. |
| **Unique key / constraint** | The database refuses two rows with the same value(s) in those columns, for example two products with the same code. |
| **Index** | A sorted lookup structure, like the index at the back of a book, so the database finds rows without reading the whole table. |
| **Normalisation** | Designing tables so each fact is stored once, to avoid contradictions. |
| **Transaction** | A group of changes that either all happen or none happen. |
| **Commit / rollback** | Make the transaction's changes permanent / undo all of them. |
| **ACID** | Atomic (all or nothing), Consistent (keys and rules always hold), Isolated (transactions don't see each other's half-done work), Durable (once committed, it survives a crash). |
| **Concurrency** | Two or more things happening at the same time, like two tills selling at once. |
| **Race condition** | A bug where the result depends on which of two simultaneous actions happens first. |
| **Row lock** | A transaction "holds" a row; others who want to lock it wait until it commits. |
| **Hashing** | A one-way scramble: you can check a password against it, but you can't turn it back into the password. |
| **Salt** | Random data mixed into a password before hashing, so equal passwords give different hashes. |
| **ORM** | Object-relational mapping: the code works with objects and the library writes the SQL (Prisma). |
| **Migration** | A versioned SQL file that changes the database structure, kept in Git. |
| **JWT** | JSON Web Token: a small signed piece of data (our user id) that proves who you are. |
| **Server component / server action** | A React component that runs on the server / a server function called straight from a form. |
| **SQL injection** | An attack where typed input is run as SQL. Blocked by parameterised queries. |

---

## Part A: What is each technology?

These are the simple questions. Answer in one or two sentences: what it is, then what it does in our app. Owner:
Mohamed, unless the tool belongs to someone's module.

### A1. What is Next.js, and why did you use it?

**Say this:** "Next.js is a framework for building web apps with React. It runs our pages on the server and lets a form
call server code directly, so the whole system is one TypeScript project with no separate API."

**Explain more:** It gives us routing (each folder in `src/app` is a page), server components (pages that read the
database on the server and send finished HTML), server actions (functions in `src/app/actions.ts` that forms call),
and middleware (code that runs before every request; ours checks for a session).

**If they push:**
- *"Why not React with a separate Express or Django API?"* "Two projects to keep in step and an API to design and
  secure. Server actions let a form call the service directly, and the browser never talks to the database. The cost
  is no public API for a future mobile app; we would add one if needed."
- *"Which version?"* Next.js 15 with the App Router.

### A2. What is React?

**Say this:** "A library for building screens out of components. Every screen, form, the till and the product tiles
are React components."

**Explain more:** A component is a function that returns what to show. When data changes, React redraws only what
changed. We use React 19. Most of our pages are server components; the interactive parts (the till cart, forms,
date pickers) run in the browser.

### A3. What is TypeScript?

**Say this:** "JavaScript with types. If we pass a number where text is expected, or misspell a field, it fails before
the app runs instead of in front of a user."

**If they push:** *"Isn't it slower?"* "No. Types are removed when the code is built; they only exist while we write
it. `npm run typecheck` checks the whole project."

### A4. What is MySQL?

**Say this:** "A relational database: data is stored in tables with rows and columns, linked by keys. All 20 of our
tables are in MySQL 8."

**Explain more:** We use the InnoDB storage engine, which gives transactions, row-level locking and foreign keys.
MariaDB 10.6 or later also works.

### A5. What is Prisma?

**Say this:** "Prisma is an ORM: the layer our code uses to talk to MySQL. We describe every table once in
`prisma/schema.prisma`, and Prisma creates the database tables, the migrations and typed code to query them."

**Explain more:** In the code we write `tx.product.update({ ... })` and Prisma writes the SQL. Because it knows the
schema, a typo in a column name is a type error. Every query it sends is parameterised, which blocks SQL injection.
It also runs our transactions (`prisma.$transaction`).

**If they push:**
- *"Doesn't an ORM hide the SQL?"* "It writes it for us, but the real table definitions are in the migration SQL in
  `prisma/migrations` and in the report's Appendix C."
- *"Why Prisma and not plain SQL?"* "Fewer mistakes: typed queries, one source of truth for the schema, and migrations
  in Git. Plain SQL would be faster to write for one query but easier to get wrong across 20 tables."

### A6. What is zod?

**Say this:** "A validation library. Every service method describes what its input must look like (for example a
price greater than zero, a quantity that is a number) and zod rejects anything else before it reaches the database."

**Explain more:** `schema.parse(input)` either returns clean, typed data or throws a `ZodError`. The server action
turns that error into a message next to the field. Validation runs on the server, so it can't be skipped by changing
the page in the browser.

### A7. What is bcrypt (bcryptjs)?

**Say this:** "A password-hashing library. We never store a password, only a bcrypt hash of it. At sign-in, bcrypt
checks the typed password against the hash."

**Explain more:** bcrypt adds a random salt and is deliberately slow (we use cost 10), so guessing millions of
passwords is impractical. `bcryptjs` is a plain JavaScript version, so it installs on any PC without compiling.

### A8. What is jose?

**Say this:** "A library for signed tokens, called JWTs. After sign-in, jose signs a small token with our user id. It
lives in a cookie, and every request checks the signature."

**Explain more:** The token is signed with HS256 using `SESSION_SECRET` from the `.env` file. Anyone can read a JWT,
but nobody can change it without the secret, or the signature check fails. jose runs in Next.js middleware, where many
older JWT libraries don't.

### A9. What is shadcn/ui?

**Say this:** "A set of ready-made interface components (buttons, dropdowns, dialogs, the date picker) that are copied
into our project, so we own the code and could style them in the bakery's colours."

**Explain more:** They are in `src/components/ui`. They are built on Radix, which handles keyboard use and screen
readers, so dropdowns and dialogs are accessible without extra work.

**If they push:** *"Why not Material UI or Bootstrap?"* "Those are installed packages with their own look. shadcn gives
us the source, so the app has one consistent look and no unused styles."

### A10. What is Tailwind CSS?

**Say this:** "A way of styling with small ready-made classes such as `p-4` or `text-sm`, instead of writing separate
CSS files. Our theme, the 'pandan and yolk' colours and the type scale, is in `src/app/globals.css`."

### A11. What is Sonner?

**Say this:** "A small library for pop-up messages, called toasts. When you record a sale, the 'Sale ... recorded'
message in the corner is Sonner. Errors from the server show the same way."

### A12. What are Vitest and Playwright?

**Say this:** "Two test tools. Vitest runs our 35 business-rule tests, which call the services against a real test
database. Playwright drives a real browser through the app as all six roles: our 12 browser checks."

### A13. What is ESLint?

**Say this:** "A tool that reads the code and flags likely mistakes and inconsistent style. `npm run lint` runs it;
the project is clean."

### A14. What are Git and GitHub?

**Say this:** "Git keeps the history of every change to the code; GitHub hosts the shared repository the four of us
worked in. The database migrations, tests, diagrams and report builders are all in it."

### A15. How do all these fit together?

**Say this:** "Top to bottom: React draws the screens with shadcn, Tailwind and Sonner. Next.js runs the pages and
server actions. The service classes check the role, validate with zod, and save in one Prisma transaction. Prisma
talks to MySQL. bcrypt and jose handle sign-in."

**Show:** slide 19 (the stack), slide 23 (one sale through the stack).

---

## Part B: The database

Owner: Shayaan (design) and Mohamed (stock tables).

### B1. How was the database designed? Is it normalised?

**Say this:** "Yes. There are 20 tables in third normal form, linked by foreign keys, so each fact is stored once. 17
come from the case study; we added an audit log, system settings and product photos. There are a few deliberate
exceptions, like storing the price on each sale line, so a sale always remembers what the customer paid."

**Explain more:** The tables by area:

| Area | Tables |
|---|---|
| Access | `users`, `audit_logs`, `system_settings` |
| Catalogue | `product_categories`, `products`, `product_images` |
| Inventory | `suppliers`, `ingredients`, `ingredient_deliveries`, `ingredient_batches`, `stock_movements` |
| Production | `recipes`, `recipe_ingredients`, `production_batches`, `production_ingredient_usage` |
| Orders | `customers`, `customer_orders`, `order_items` |
| Sales | `sales`, `sale_items` |

How it meets each normal form:

- **1NF, one value per cell:** a sale of three products is three rows in `sale_items`, not one column with a list.
- **2NF, no partial dependency:** every table has a single-column primary key (`id`), so a column can't depend on
  half a key.
- **3NF, no column depends on another non-key column:** a sale line doesn't store the product's name or category; it
  points to the product. Rename a product once and every screen shows the new name.

Many-to-many links have their own tables: `recipe_ingredients` (recipe ↔ ingredient), `order_items` (order ↔
product), `sale_items` (sale ↔ product), `production_ingredient_usage` (batch ↔ ingredient).

**If they push:**
- *"Storing stock_qty is duplication: you could add up the movements."* "It's a deliberate, controlled exception for
  speed: every screen reads stock. It only changes in one method, together with a movement row, in the same
  transaction. Test TC-28 checks every balance agrees with its batches and movement history."
- *"Unit price on the sale line duplicates the product price."* "It's a different fact: the product table holds
  today's price; the sale line holds what was charged that day. A price change must not rewrite past sales or
  reports."
- *"Why does production_batches store product_id when the recipe already has it?"* "For reporting: production by
  product without joining through recipes, and the batch keeps its product even if the recipe is replaced."
- *"Is there an ERD?"* "Yes, in the report, generated from the schema by `docs/diagrams/build.py`."

**Show:** `prisma/schema.prisma`; the ERD in the report.

### B2. Why MySQL and not a NoSQL database like MongoDB?

**Say this:** "Bakery data is highly related: recipes link products to ingredients, orders link customers to products.
Every stock change touches several tables at once and must be all or nothing. Foreign keys, unique keys, exact
decimals and transactions are what a relational database is built for."

**If they push:** *"MongoDB has transactions too."* "It does now, but we'd lose foreign keys and unique constraints
across collections, and the integrity rules would move into our code. The case study's data is tabular and fixed in
shape, which suits SQL."

### B3. Which indexes did you use, and why?

**Say this:** "Two kinds. Unique indexes that enforce rules, like one product per code and one reference per sale.
And normal indexes on the columns we search and filter by, like expiry date and order status, so lookups are fast."

**Explain more:** There are 15 `@@index` entries and 16 unique keys in the schema. MySQL also indexes every foreign
key automatically.

| Index | Type | Why |
|---|---|---|
| `products.code`, `ingredients.code`, `users.username`, `suppliers.name`, `product_categories.name`, `customers.phone` | unique | No duplicate codes, usernames, suppliers or customers |
| `sales.reference`, `customer_orders.reference`, `ingredient_deliveries.reference`, `production_batches.reference` | unique | Every reference is different |
| `(ingredient_id, batch_number)` | unique | A batch number appears once per ingredient |
| `(recipe_id, ingredient_id)`, `(batch_id, ingredient_id)`, `(order_id, product_id)`, `(sale_id, product_id)` | unique | No ingredient or product listed twice on the same recipe, batch, order or sale |
| `ingredient_batches.expiry_date` | normal | Near-expiry and expired warnings and report |
| `customer_orders (status, collection_at)` | normal | Pending orders and the daily plan's orders due today |
| `production_batches (production_date, status)` | normal | The daily production plan |
| `stock_movements (ingredient_id, created_at)`, `(product_id, created_at)`, `(type, created_at)` | normal | Movement history per item; wastage report by type and date |
| `sales.sale_date`, `ingredient_deliveries.delivery_date` | normal | Sales reports and delivery history by date |
| `products (category_id, is_active)`, `recipes (product_id, is_active)` | normal | Active products by category; a product's active recipe |
| `audit_logs (entity, entity_id)`, `(action, created_at)` | normal | Audit history of one record; filtering the log |

**If they push:**
- *"Why not index every column?"* "Each index slows inserts and updates and takes space. We indexed what is searched,
  joined or must be unique."
- *"What kind of index is it?"* "InnoDB uses B-tree indexes: sorted trees, good for exact matches and ranges, like
  'all batches expiring before a date'."
- *"What is a composite index?"* "An index on several columns, like `(status, collection_at)`. MySQL can use it for a
  search on the first column alone too (the leftmost-prefix rule)."
- *"What is the clustered index?"* "In InnoDB the primary key is the clustered index: rows are stored in `id` order."

### B4. Indexing or hashing: what's the difference?

**Say this:** "Two different jobs. Indexing is for the database: finding rows fast and enforcing uniqueness. Hashing
is for security: passwords are stored only as bcrypt hashes."

| | Indexing | Hashing |
|---|---|---|
| Purpose | Speed and uniqueness | Protect passwords |
| Where | MySQL (B-tree indexes) | bcryptjs, stored in `users.password_hash` |
| Can you get the original back? | Yes, it's just sorted data | No, it's one-way |

**If they push:** *"Are your references hashes?"* "No. They are readable and sequential, like `SALE-20261214-0001`:
a prefix, the date and a counter for that day."

### B5. Why Decimal and not float for money?

**Say this:** "Floats can't store most decimal fractions exactly: 0.1 plus 0.2 isn't exactly 0.3. Money is
`Decimal(10,2)`, exact to the laari; quantities are `Decimal(12,3)`, exact to the gram or millilitre."

**If they push:** *"Where is the total worked out?"* "Always on the server, from prices in the database. The browser
never sends a price or a total."

### B6. How do you handle dates?

**Say this:** "Date-only columns like delivery, expiry and production date are stored at midnight UTC, so a date never
moves by a day because of the computer's time zone. Helper functions `parseDate`, `today` and `isoDate` in
`src/lib/utils.ts` are the only way dates are made."

### B7. What happens if someone deletes a product that has been sold?

**Say this:** "They can't. Products are deactivated, not deleted: a deactivated product can't be sold, ordered or
planned, but its history stays. The foreign keys would also refuse to delete a row that other rows point to."

**Explain more:** Prisma's default for a required relation is `Restrict`. Only two relations cascade, both where the
child has no meaning alone: a product's photo, and a recipe's ingredient lines.

### B8. Did you use migrations? How is the database set up?

**Say this:** "Yes. Prisma Migrate keeps every schema change as an SQL file in `prisma/migrations`, in Git. There are
two: the initial schema and product photos. `npm run setup` applies them and loads the sample data."

**Explain more:** The seed script (`prisma/seed.ts`) simulates 45 days of bakery activity: deliveries, batches, sales,
orders and waste. Before it writes anything, it checks that every ingredient balance matches its batches and that no
product stock is negative, and stops with an error if not.

### B9. How are images stored?

**Say this:** "In the `product_images` table as a MEDIUMBLOB, one photo per product, at most 2 MB, JPEG, PNG or WebP
only. A route (`src/app/product-image/[id]`) serves them."

**If they push:** *"Isn't storing files in a database bad practice?"* "For a few dozen small photos it keeps backup to
one database and needs no file server. At scale we'd move them to object storage and keep only the address."

---

## Part C: Concurrency and transactions

This is the question most likely to be pushed hard. Owner: Firushan (the till), Mohamed (stock), Shayaan (design).
**Be honest: we protect against half-saved changes completely, but we do not lock stock against two simultaneous
sales. Say so before they find it.**

### C1. How do you handle concurrency?

**Say this:** "Every change runs in one database transaction, so it's all saved or nothing is, and nobody ever sees a
half-finished sale. Unique keys stop duplicate codes and references, even if two requests arrive together. What we
don't have yet is a row lock on stock: if two tills sell the last item at exactly the same instant, both could
succeed. We know the fix, and it's first on our list."

**Explain more, plain version:** Think of the stock figure as a number on a whiteboard. Each till reads it, checks
there's enough, and writes the new number. If two tills read "1" at the same instant, both see enough, and both
write. A lock would make the second till wait until the first has finished, like a single queue at one counter.

**Explain more, technical version:** `ProductService.changeStock()` reads the product, checks `stockQty + delta >= 0`,
then does `update ... increment: delta`. The increment itself is atomic in MySQL, so no update is lost, but the check
is based on a plain read. Under MySQL's default isolation level (REPEATABLE READ), a plain read doesn't lock, so two
transactions can both pass the check:

| Time | Till A | Till B |
|---|---|---|
| t1 | Begins a transaction; reads stock = 1 | Begins a transaction; reads stock = 1 |
| t2 | Check 1 − 1 ≥ 0: passes | Check 1 − 1 ≥ 0: passes |
| t3 | Updates stock to 0; commits | Waits for A's row lock on the update |
| t4 | | Updates stock to −1; commits |

### C2. How would you fix it?

**Say this:** "Make the check and the change one step the database guarantees. Three options, and we'd use the first
two together."

1. **Conditional update:** `UPDATE products SET stock_qty = stock_qty - 2 WHERE id = ? AND stock_qty >= 2`, then check
   that one row changed. In Prisma: `updateMany` with `stockQty: { gte: 2 }` and refuse if `count` is 0. The database
   checks and changes in one atomic statement.
2. **Row lock:** read the product with `SELECT ... FOR UPDATE` inside the transaction (a raw query in Prisma). The
   second till waits until the first commits, then sees the new figure.
3. **Safety net:** a `CHECK (stock_qty >= 0)` constraint in the migration (MySQL 8.0.16 and later enforce it), so the
   database refuses a negative figure whatever the code does.

**If they push:**
- *"Why didn't you do it?"* "We found it while preparing for the presentation, after the final build was tested. A
  bakery counter usually has one or two tills, so it's rare, but it is a real gap and we'd rather say so."
- *"Optimistic or pessimistic locking?"* "Pessimistic (a row lock) holds the row for a few milliseconds and makes
  others wait. Optimistic adds a version number and retries if it changed. For a till, the conditional update is the
  simplest: no retry loop and no waiting beyond one statement."
- *"Would locks cause deadlocks?"* "Only if two transactions lock rows in opposite orders. A sale with several products
  should lock them in a fixed order, for example by product id. If MySQL detects a deadlock it rolls one back, and
  nothing half-done is saved."

### C3. What is a transaction, and how do you use them?

**Say this:** "A group of changes that either all happen or none happen. Every service method that changes data runs
inside `prisma.$transaction`: a sale, its lines, the stock change, the movements and the audit entry are saved
together. If any rule fails, everything rolls back."

**Explain more:** The `tx` object passed into the transaction is used for every query inside it. A `RuleError`
thrown anywhere inside makes Prisma roll back. Test TC-15 proves a failed batch finalisation leaves no partial
update; TC-22 proves a refused sale saves nothing.

### C4. What is ACID? Does your system have it?

**Say this:** "Atomic, Consistent, Isolated, Durable. MySQL's InnoDB gives all four for each transaction. Our part is
to put every related change in the same transaction, which we do."

**If they push:** *"Isolation: which level?"* "MySQL's default, REPEATABLE READ. Our services don't change it. That
level doesn't stop the two-tills case on its own, because plain reads don't lock; that's why the fix needs a locking
read or a conditional update."

### C5. What happens if the server crashes in the middle of a sale?

**Say this:** "The transaction never commits, so MySQL rolls it back when it restarts. Either the whole sale exists,
with its lines and stock change, or none of it does."

### C6. What if two sales get the same reference number?

**Say this:** "They can't both be saved: the reference column has a unique index. The reference is worked out inside
the transaction from the last one that day; if two sales picked the same number at the same instant, the second insert
would be refused, its transaction rolled back, and the user would see 'Something went wrong. Nothing was saved.' and
could press the button again."

**If they push:** *"So the user gets an error?"* "In that rare case, yes, and nothing is corrupted. A retry on a
unique-key error (Prisma code P2002) would make it invisible; that's an easy improvement."

### C7. Two managers edit the same product at once: what happens?

**Say this:** "The last save wins; both are audited, so you can see who changed what and when. For a small bakery
that's acceptable. A version column with a check on update (optimistic locking) would warn the second manager."

### C8. Why don't you use database triggers or stored procedures?

**Say this:** "We kept every business rule in one place, the TypeScript services, where they return clear messages
and are tested directly. The database enforces what it's best at: keys, uniqueness and types. A CHECK constraint on
stock would be a sensible extra safety net."

---

## Part D: Database and application security

Owner: Shayaan (database and design), Firushan (sign-in and roles), Ahmed (testing of it).

### D1. How do you stop SQL injection?

**Say this:** "All queries go through Prisma, which sends values separately from the SQL: parameterised queries. We
never build SQL by joining strings. Input is also validated by zod first."

**If they push:** *"Is there any raw SQL?"* "Only in the seed script, to empty the tables before reloading sample
data, with fixed table names and no user input. The application itself has none."

### D2. How are passwords stored?

**Say this:** "Only as bcrypt hashes with a random salt, cost 10. The plain password is never stored or logged. At
sign-in, bcrypt compares the typed password with the hash."

**If they push:**
- *"Why not SHA-256 or MD5?"* "They are fast, so an attacker can try billions per second. bcrypt is deliberately slow
  and salted, so pre-computed tables don't work."
- *"What does the sign-in error say?"* "'Incorrect username or password.' for both cases, so it doesn't reveal which
  usernames exist."
- *"Is there an account lock-out?"* "No. That's a known gap (NFR-01 in the report); we'd lock an account for a few
  minutes after several wrong passwords."

### D3. How is the session protected?

**Say this:** "After sign-in, the server signs a token with our user id using jose and a secret key. It goes in a
cookie that page scripts can't read (httpOnly), that isn't sent from other sites (SameSite=Lax), that's HTTPS-only in
production (Secure), and that expires after eight hours."

**Explain more:** The middleware (`src/middleware.ts`) checks the signature before every request and sends you to
sign-in if it's missing or wrong. `currentUser()` also re-reads the user from the database on every request, so a
deactivated account loses access straight away.

**If they push:** *"Signed or encrypted?"* "Signed. Anyone could read the user id inside, but nobody can change it or
forge one without the secret, which is in `.env` and never in Git."

### D4. How do you make sure people only do their own job?

**Say this:** "One permission table, `PERMISSIONS` in `src/lib/auth.ts`, checked three times: the sidebar hides what
you can't use, each page calls `requireUser()` and shows Access denied, and every service method calls `assertCan()`
before it changes anything. The last check is on the server, so it can't be bypassed."

**Show:** the browser check tried 99 out-of-role pages; all were refused. TC-04, TC-24 and TC-25 test the matrix.

### D5. What about database credentials and secrets?

**Say this:** "The database address, user and password, and the session secret, are in a `.env` file that is never
committed. `.env.example` shows the names with placeholder values."

**If they push:** *"Does the app connect as root?"* "It shouldn't: `.env` names its own MySQL user, and the test setup uses a dedicated `sbms` user. For
production we'd give that user only the rights it needs on the `sbms` database (least privilege), and a separate user
for migrations."

### D6. Is the data encrypted?

**Say this:** "Passwords are hashed. Other data isn't encrypted inside the database, which is normal for this kind of
system. For a real deployment we'd use HTTPS for data in transit, MySQL's encryption at rest for the files on disk,
and encrypted backups."

### D7. What about XSS and CSRF?

**Say this:** "React escapes everything it displays, so typed text can't run as a script. Server actions only accept
requests from the same site (Next.js checks the Origin header), and the cookie is SameSite=Lax, which together protect
against cross-site requests."

### D8. What is the audit log for?

**Say this:** "Accountability. Price changes, stock adjustments, write-offs, cancellations, user changes and settings
are recorded with who, when, and what changed. The entry is written in the same transaction as the change, so there's
never a change without its record."

**If they push:** *"Can the audit log be edited?"* "Not from the app: there's no screen or service method that changes
or deletes an entry. Someone with direct database access could, which is another reason for least-privilege users."

### D9. What about personal data (GDPR)?

**Say this:** "We store only what the case study needs: customer name, phone and optional email, and usernames for
staff. Payment details are never stored, because there's no payment gateway. A real roll-out would need a privacy
notice, a retention period and a way to delete a customer's details on request."

### D10. Backups?

**Say this:** "Not in this version: it runs locally. For production, nightly `mysqldump` (or managed backups),
stored off the server, and a restore that's actually tested."

---

## Part E: How the code meets the case study

Owner: each module owner for their own rules; Ahmed for the overall mapping.

### E1. How does the code enforce the case study's rules?

**Say this:** "Every rule has one home: a method in one of seven service classes. Each method checks the role,
validates the input with zod, and makes its changes in one transaction. The pages only show things; the rules are in
the services, so they're tested directly."

| Case study rule | Where in the code | Proved by |
|---|---|---|
| Stock changes only through recorded events | `ProductService.changeStock()`, `InventoryService.consume()` / `addBatch()` | TC-11, TC-13, TC-28 |
| Expired ingredients can't be used; earliest expiry first | `InventoryService.usable()`, `consume()` | TC-06 |
| Low stock and near-expiry warnings | `InventoryService.alerts()`, dashboard | TC-02, TC-06 |
| A batch can't start or finish if ingredients are short | `ProductionService.startBatch()`, `completeBatch()` | TC-01, TC-15, TC-16 |
| Recipe estimates for a planned batch | `ProductionService.estimate()` | TC-14 |
| Orders follow fixed statuses; Ready only when all prepared | `OrderService.TRANSITIONS`, `changeStatus()` | TC-03, TC-20, TC-31 |
| Only manager or admin cancel orders; stock returned | `OrderService.cancel()` | TC-21 |
| Counter sale saved and stock reduced | `SalesService.recordSale()` | TC-05, TC-22 |
| Price must be above zero; unique product codes | `ProductService` (zod and unique key) | TC-07, TC-08 |
| Write-offs with a reason, audited and reported | `ProductService.writeOff()` | TC-32 |
| Role permissions | `PERMISSIONS`, `assertCan()` | TC-04, TC-24, TC-25 |

### E2. Why does an order take stock at Ready for Collection and not when it's placed?

**Say this:** "Many products are baked on the day, so they don't exist yet when an order is confirmed. Ready is when
the items are physically set aside, so that's when they leave stock. Cancelling a Ready order puts them back."

### E3. Why can't customers cancel their own orders?

**Say this:** "The case study gives cancelling to authorised staff only, because a special cake may already be in
production. Only the manager or administrator can cancel, with a reason, and it's audited."

### E4. Why is the price stored on the order and sale lines?

**Say this:** "So past orders, sales and reports never change when a price changes. The line keeps what was charged
at the time; the product keeps today's price."

### E5. Why are expired batches not deleted automatically?

**Say this:** "Throwing stock away is a decision with a cost, so it must be recorded with a reason and a user. Expired
batches stop counting as usable straight away, and stay visible until written off."

---

## Part F: Scrum and the sprints

Owner: Ahmed (Scrum Master), Shayaan (Product Owner).

### F1. Was it really Scrum?

**Say this:** "Yes, adapted for students. We had a prioritised product backlog, five three-week sprints each ending in
working software, a planning meeting, a sprint review where each owner demonstrated their module against the case
study, and a retrospective. Shayaan was Product Owner and Ahmed was Scrum Master."

**If they push:**
- *"Daily stand-ups?"* "No. We met every Monday, 27 meetings, and used a WhatsApp group for blockers between meetings.
  With other modules to study, daily meetings weren't realistic; we wrote that adaptation down."
- *"Who was the customer?"* "There wasn't a real one. The case study was the acceptance standard, and Shayaan made the
  priority calls as Product Owner. Every unclear point was written down as an assumption."
- *"Story points? Velocity?"* "We didn't estimate in story points. Each sprint goal was one or two modules with one owner, so
  progress was clear from the Trello cards moving to Done. Story points would be our first addition."

### F2. What happened in each sprint?

| Phase | Dates (2026) | Goal | Owner |
|---|---|---|---|
| Analysis | 1 Jun – 28 Jun | Requirements, business rules, assumptions, backlog | Ahmed |
| Design | 29 Jun – 26 Jul | Architecture, UML, database, screens | Shayaan |
| Sprint 1 | 27 Jul – 16 Aug | Database, sign-in, roles, product catalogue | Shayaan, Firushan |
| Sprint 2 | 17 Aug – 6 Sep | Ingredients, suppliers, deliveries, batches, movements | Mohamed |
| Sprint 3 | 7 Sep – 27 Sep | Recipes, production plan, batch recording | Shayaan |
| Sprint 4 | 28 Sep – 18 Oct | Customer and special orders, customer area, counter sales | Ahmed, Firushan |
| Sprint 5 | 19 Oct – 8 Nov | Dashboard, reports, administration, audit log | Mohamed, Shayaan |
| Testing | 9 Nov – 22 Nov | Business-rule tests, browser check, defect fixing | Ahmed |
| Review and handover | 23 Nov – 6 Dec | Requirement check, report, demonstration | All |

### F3. Why that order?

**Say this:** "Dependencies. Roles and products first, because everything uses them. Inventory before production,
because batches use ingredients. Production before sales, because sales need product stock. Reports last, because
they read everything."

### F4. Why two months of analysis and design before code?

**Say this:** "The modules depend on each other. Agreeing the database and the rules first meant four people could
build at the same time without rewriting each other's work."

**If they push:** *"Isn't that waterfall?"* "The analysis was up front, but the building was iterative: each sprint
delivered a working module, reviewed against the case study, and the retrospective changed how we worked next."

### F5. How did you track the work?

**Say this:** "A Trello board with five columns: Backlog, In sprint, In progress, Review, Done. Each card was a
backlog item from the requirements catalogue with its owner's name. Ahmed took minutes at every Monday meeting and
kept them in a shared OneDrive folder."

### F6. What did the retrospectives change?

**Say this:** "Two examples. After sprint 2 we agreed to publish a small working part early so others could start.
After sprint 3, when production waited on inventory code, we agreed shared method names and inputs before building."

### F7. What documentation did you produce?

**Say this:** "A requirements catalogue (functional requirements, business rules, non-functional requirements and
screens), use case, activity and class diagrams, the ERD, the sprint plan and backlog, meeting minutes, test
evidence, the group report and four individual reports."

### F8. How did you divide the work?

**Say this:** "One owner per module. Shayaan: foundation and production. Firushan: catalogue and counter sales.
Mohamed: inventory and reports. Ahmed: orders, testing and documents. Shared files, like the server actions, had a
section per owner."

### F9. What would you do differently?

**Say this:** "Agree the shared method names in the design phase rather than sprint 1, write tests alongside the code
instead of at the end, and start the browser checks from sprint 2."

---

## Part G: Testing

Owner: Ahmed.

### G1. How many tests, and do they pass?

**Say this:** "35 business-rule tests and 12 browser checks, all passing. The browser check opened 66 pages as all six
roles with no errors, and all 99 attempts to open a page outside a role were refused."

### G2. What kind of tests are they?

**Say this:** "The business-rule tests call the real service classes against a real MySQL test database, then check
the database. So they're integration tests, not mocks: they prove the transactions, keys and rollbacks work."

**Explain more:** Before the tests run, `tests/setup.ts` applies the migrations and the seed to a separate database
called `sbms_test`, so the working data is never touched. TC-01 to TC-06 are the six scenarios in the report
template. Playwright (`tests/ui_check.py`) signs in as each role in a real browser and takes the report screenshots.

### G3. Give an example of a boundary or negative test.

- TC-07: a price of zero or below is refused.
- TC-12: a delivery with zero quantity, impossible dates or a duplicate batch number is refused.
- TC-13: an adjustment can't remove more than is in stock.
- TC-15: a failed batch finalisation leaves no partial update.
- TC-22: a sale for more than the stock available saves nothing.

### G4. What didn't you test?

**Say this:** "Load and concurrency with many users at once, use by real bakery staff, and code coverage. Accessibility
was designed for, through Radix components and keyboard use, but not audited with a tool."

### G5. What defects did testing find?

1. Sign-in and registration pages showed an old setting, because they were built once: now rendered per request.
2. Sample-data stock grew without limit: products are now baked when stock runs low.
3. Stock movements were out of time order: events are now generated in order within each day.
4. Form side panels were too narrow: widened.
5. The counter-sales table was cut off and the dropdown slow: replaced with product tiles.

### G6. Did you do user-acceptance testing?

**Say this:** "Within the team: on 20 November each of us walked through a module we hadn't built, signed in as the
role that uses it, and checked it against the case study. Real bakery staff weren't available."

---

## Part H: Challenges, limitations and the future

### H1. What were the biggest challenges?

**Say this:** "Dependencies between modules, especially production waiting on inventory in sprint 3; making stock
always agree with its history; and realistic sample data, which took several attempts."

### H2. What are the limitations?

**Say this:** "It runs locally with sample data, real staff haven't used it, there's no stock lock for simultaneous
sales, no sign-in lock-out and no report export. Payments are recorded, not processed, as the case study asks."

### H3. Could the bakery use it tomorrow?

**Say this:** "Not safely. It needs hosting with HTTPS, tested backups, the demo accounts removed, the stock lock and a
sign-in lock-out first. The business logic itself is complete for the case study."

### H4. How would it scale to more branches or more users?

**Say this:** "More users: the app server is stateless, so you can run several copies behind a load balancer, with the
same database. More branches: there's no branch in the schema yet, so it would need a branch table and a branch key on
stock, batches, orders and sales."

### H5. Why no payment gateway?

**Say this:** "The case study says payments are recorded, not processed. We store the method (cash, card or bank
transfer) for the reports. Processing cards would bring PCI DSS duties the brief doesn't need."

### H6. Did you use AI tools?

Answer honestly and in line with the module's policy: say what they were used for, and how the team checked the
output (reviews, tests, running it).

---

## Key numbers

- 6 roles; 20 tables (17 from the case study, plus `audit_logs`, `system_settings`, `product_images`); 15 indexes and
  16 unique keys; 2 migrations.
- 8 functional requirements (FR-01 to FR-08), 14 business rules (BR-01 to BR-14), 8 non-functional requirements
  (NFR-01 to NFR-08), 6 screens (GUI-1 to GUI-6).
- Project: 1 June to 6 December 2026: 4 weeks analysis, 4 weeks design, 5 three-week sprints, 2 weeks testing,
  2 weeks review; 27 Monday meetings; 5 defects fixed in testing.
- Tests: 35/35 business-rule tests (Vitest, real MySQL test database); 12/12 browser checks (Playwright); 66 pages
  with no errors; 99 out-of-role requests refused.
- Sample data: 45 simulated days.
- Money `Decimal(10,2)`; quantities `Decimal(12,3)`; dates at UTC midnight.
- Security: bcrypt cost 10; signed session cookie (HS256, httpOnly, SameSite=Lax, Secure in production, 8 hours);
  permissions checked on the server; audit log.
- Stack: Next.js 15, React 19, TypeScript 5, MySQL 8, Prisma 6, zod 4, bcryptjs, jose, shadcn/ui, Tailwind CSS 4,
  Sonner, Vitest 3, Playwright.
