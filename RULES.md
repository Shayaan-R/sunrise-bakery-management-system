# SBMS rulebook

Rules for anyone, human or AI, changing this project. If a request conflicts with a rule here, say so before
doing it.

## 1. Scope

1. The case study (`docs/brief/Case_Study.docx`) decides what the system does. Build only what it asks for.
2. Every table, field and feature must trace to a sentence in the case study. If it does not, do not add it.
   How a screen lays out those fields is not fixed by the case study and may change to make the work easier,
   as long as no field the case study names is removed.
3. Already decided as out of scope: payment processing, charts other than the dashboard's 7-day sales bars, PDF export,
   notifications, emails, landing pages, dark mode, multi-site support.
4. The only additions beyond the case study's suggested tables are `audit_logs`, `system_settings` and
   `order_items.prepared`, each required by a stated requirement, and the optional product photo
   (`product_images`, `products.image_updated_at`), added so counter staff and customers can find products by sight.
   Do not add more without a reason tied to the case study.
5. Record every scope decision, with its reason, under "Decisions made" in `docs/PROJECT_SUMMARY.md`.

## 2. User interface

1. Use shadcn/ui components as they come, light mode only. Do not restyle `src/components/ui/`. The look comes
   only from the theme in `src/app/globals.css`: the "pandan and yolk" palette (pandan green for actions, yolk
   yellow for the brand mark and attention counts, a pale green-grey page behind white cards; every text colour
   passes WCAG AA) and the table look set on the shadcn `data-slot`s. Change colours there, never in a page.
2. No emoji anywhere: UI, seed data, docs, commit messages.
3. The only brand mark is `BrandMark` (a yolk tile with a croissant icon, and the name), used in the sidebar,
   the sign-in pages and the shop header, plus the browser-tab icon `src/app/icon.svg` in the same colours.
4. No gradients, blur, glass effects, glows, shadows for decoration, animated backgrounds or illustrations.
5. No decorative icons. An icon is allowed only where it does a job: the sidebar menu (it is all that shows
   when the sidebar is collapsed), urgent and warning markers next to their text, search, and sign out.
6. Statuses are always shown as text in `StatusBadge`. Colour supports the label and never replaces it.
7. Every page uses `PageHeader` (plain title and one description line). Lists use `Section`, `FilterBar`,
   `Table` and `Pager` (20 rows per page). Forms open in a `FormSheet` side panel. Filters apply as soon as
   they change; there is no Apply button.
8. Counter Sales and the customer shop are built for touch screens: products are `ProductTiles` (photo, name,
   price, stock), buttons there are at least 44 px high, and the basket shows minus and plus buttons.
   A product without a photo shows a plain tile with its initials (`ProductImage`), never a stock illustration.
9. A table row carries its next step as a button where one exists (for example Start, Confirm, Ready), and a
   button that cannot work yet is disabled with the reason shown nearby, not hidden.
10. Tables must fit a 1280 px wide window without sideways scrolling. Put secondary details (codes, dates,
   staff) as a small second line in a cell rather than adding a column.
11. Every failed action shows a message that says what went wrong and what to do, for example
   "Cannot finalise this batch: Flour needs 12 kg, only 8.5 kg available."
12. Date fields use the browser's date and datetime inputs.
13. Every dropdown is `Choice` (the shadcn Select). Never use a native `<select>`. In filter rows, dropdowns are
   `w-44`, dates `w-40` and search boxes `w-64`.
14. One typeface (Figtree) and one type scale: page title 24 px (`PageHeader`), card and panel titles 16 px
   semibold (`Section`), body and tables 14 px, hints and second lines 12 px, headline figures `text-figure`
   (26 px). Do not add other font sizes or weights.
15. Layout: everything is left-aligned; a block's actions sit on the right of its title row; numbers are
   right-aligned in tables; pages keep 24 px between blocks; tabs are the underlined `TabLinks` under the
   page header. The top bar shows where you are (menu group, page, tab).

## 3. Code structure

1. Keep the codebase small. Do not create a file for a small helper, type or constant: put it in the file that uses it.
2. One page file per screen. One service class per business area. All server actions live in `src/app/actions.ts`.
3. Shared UI goes in `src/components/forms.tsx` or `src/components/layout.tsx`, not in new component files.
4. Name things after what they are in the case study (batch, delivery, reorder level, special order).
5. Comments only where the reason is not obvious from the code.
6. `npm run lint` and `npm run typecheck` must pass with no errors or warnings before a commit.

## 4. Business rules and data

1. Every business rule is enforced in a service method on the server, never only in the browser.
2. Every service method that changes data starts with `assertCan(actor, "<permission>")`.
   Role access is defined once, in `PERMISSIONS` in `src/lib/auth.ts`.
3. Validate all input with zod inside the service. Throw `RuleError` for anything the user should read.
4. Every change to stock or orders runs inside one `transaction()` (`src/lib/db.ts`): all of it is saved or none of it,
   and it is retried if two requests took the same new reference or met in a deadlock.
5. Stock changes only through the stock methods (see CLAUDE.md) and always writes a stock movement.
6. Price changes, stock adjustments, order status changes, order cancellations, user changes and setting changes
   are written to the audit log with `AdminService.audit()`.
7. Nothing is deleted from the business records. Products, suppliers and users are deactivated; orders and batches
   are cancelled. Stock movements and audit entries are never edited.
8. Passwords are only ever stored as bcrypt hashes.
9. A schema change needs a new migration (`npx prisma migrate dev --name <what changed>`). Never edit an existing
   migration. Then update `prisma/seed.ts` so its consistency check still passes.

## 5. Testing

1. A new or changed business rule needs a test in `tests/business-rules.test.ts` that calls the service and then
   checks the database.
2. TC-01 to TC-06 are the six scenarios fixed by the report template. Do not renumber them. New tests start at TC-40.
3. Fix a failing test by fixing the app, not by weakening the test.
4. Run `npm test` before every commit. After UI changes, also run `python tests/ui_check.py` and reseed afterwards.
5. Only report test results that were actually observed.

## 6. Diagrams, report and documents

1. Diagrams are generated by `docs/diagrams/build.py` from the schema and the services. After a schema or service
   change, regenerate them so they match the code.
2. The group report and individual report are generated by the scripts in `docs/report/`. Edit the scripts,
   then regenerate. Do not hand-edit the generated Word files in the repo.
3. The group report must follow `docs/brief/Group_Report_Template.docx`: same chapters, tables and order.
4. Names, IDs, roles, module ownership and sprint dates come from `docs/TEAM.md` only; change them there first,
   then in the report builders. This is a pilot run: the meetings, minutes, tutor feedback, signatures and
   reflections in the report builders are mock content that must stay consistent with `docs/TEAM.md`. For a real
   submission, replace them with the group's real facts and do not invent new ones.
5. References must be real sources that have been checked, in Harvard style unless told otherwise.
6. Keep `README.md` and `docs/PROJECT_SUMMARY.md` up to date when commands, structure or decisions change.

## 7. Git

1. Work on a branch, not on `main`, and merge through a pull request. Commit each finished piece of work with a
   plain, descriptive message and no emoji.
2. Each module has one owner (`docs/TEAM.md`). Change another member's module only after agreeing it with them.
3. Never commit `.env`, database dumps, `node_modules`, `.next`, local copies of the project or zip files.
4. The demo accounts and the password `Bakery@123` are for local use only and must be changed before any real use.
