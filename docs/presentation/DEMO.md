# Live demo guide (Firushan drives, each owner talks)

The live demo comes after slide 25 and lasts about **10 minutes**. It follows the order of the five problems on the
slides, so the markers see each fix from the user's side. Firushan drives the laptop; whoever built the module says
the line in the "Say" column. Every account uses the demo password `Bakery@123`.

## Before the session (the evening before, and again 15 minutes before)

1. Reset the sample data, so every record below is in the state this guide expects:
   `npm run db:seed`
   Seeding builds "today" from the date it runs, so reseed **on the day of the presentation**.
2. Start the app with `npm run dev`, open <http://localhost:3000> and sign in once as `admin`, so the first pages are
   already compiled. A cold page can take 20 to 30 seconds to open the first time.
3. Open these pages once as `manager` to warm them up: Dashboard, Ingredients, Production, Customer Orders, Counter
   Sales, Product Catalogue, Reports. Then open the shop once as `customer`.
4. **Do a full dry run** of the steps below, then reseed. Steps 2, 4 and 7 add new records, so check the wording of
   those forms on your machine before the day.
5. Set the browser zoom to 125% so the back of the room can read it, and close every other tab.
6. Keep the slides open in a second window, so you can go back to slide 26 when you finish.

Do not run `python tests/ui_check.py` after reseeding: it records sales and orders and changes the data below.

## The demo, step by step (about a minute each)

Sign out between steps with the sign-out icon at the bottom of the sidebar.

| # | Min | Sign in as | Do this | What the audience should see | Say (who) |
|---|---|---|---|---|---|
| 1 | 1 | `manager` (Mariyam Shifa) | Open the **Dashboard**. Point at the alert cards and the seven-day sales chart. | Low-stock, near-expiry and expired counts; today's sales; orders due. | "Everything the manager used to chase on paper is on one screen." (Mohamed) |
| 2 | 1.5 | `inventory` | Ingredients: note **Bread flour** stock. Record a delivery from **Maldives Flour Mills**: Bread flour, 25 kg, any batch number, expiry three months ahead. Back to Ingredients. | Bread flour rises by 25 kg; the new batch appears under Batches with its expiry date. | "Each delivery line is a batch with its own expiry, and stock changed because something happened." (Mohamed) |
| 3 | 1 | `baker` (Ibrahim Naseer) | Production: on today's plan, point at **Start** greyed out on **Chocolate Fudge Cake (1 kg)** (planned, 40 units), then press **Open**. | A red "Insufficient stock" box: cocoa powder needs 4 kg with 2.3 kg available; whipping cream needs 10 L with 3.8 L available. **Start batch** is greyed out. | "The plan checks the recipe against usable stock; the service refuses it too." (Shayaan) |
| 4 | 1.5 | `baker` | Open the **Dinner Rolls (pack of 6)** batch (In Progress, 24 units). Record 24 produced and the amount of each ingredient used (the recipe amounts), then finalise. Open Product Catalogue. | The batch becomes Completed; Dinner Rolls stock rises by 24. | "Ingredients came out earliest expiry first, and the rolls went into stock, in one transaction." (Shayaan) |
| 5 | 1 | `sales` (Fathimath Nisha) | Counter Sales: tap **White Sandwich Loaf** twice, choose **Cash**, press **Record sale**. | The tile shows 29 in stock before and 27 after. The total is MVR 50.00, and a toast confirms the sale. | "The total comes from the server, and stock fell in the same transaction." (Firushan) |
| 6 | 1 | `sales` | Customer Orders: open **Khadheeja Latheef's** order (In Preparation, collection today 18:00) and press **Mark as Ready for Collection**. | "Cannot mark Ready for Collection: 1 item(s) not confirmed as prepared (Chocolate Chip Cookies (pack of 6))." | "Ready is when stock is set aside, so every item must be prepared first." (Ahmed) |
| 7 | 1 | `customer` (Aminath Leena) | Open the shop. Show **My orders** (her Custom Celebration Cake and its status), then place a small order, for example two croissants, collection tomorrow. | The new order appears in My orders as Received. | "Customers order online; staff see the same order with a reference." (Ahmed) |
| 8 | 1 | `manager` | Product Catalogue: **Write off** Butter Cookies (pack of 6), quantity 2, reason "Unsold at closing". Then Reports, **Wastage** tab, then **Best sellers**. | Stock goes from 27 to 25; the write-off appears in the wastage report with the reason. | "Waste is recorded with a reason and audited; the reports show what sells." (Mohamed) |
| 9 | 0.5 | `sales` | Type `localhost:3000/reports` in the address bar. | The "Access denied" page. | "The server checks the role, so a direct request can't get round it." (Firushan) |

That is about 9.5 minutes; use the rest for a short pause or one quick extra, such as the admin **Audit Log** showing
the write-off from step 8 with who did it and when.

## If something goes wrong

- **A page is slow or blank:** say "it's compiling the page for the first time" and wait; refresh once if needed.
- **The data is not as described** (for example someone already sold loaves): describe what is on screen. Numbers
  change, but the rule does not. Avoid reseeding during the demo, because it takes too long.
- **Running over time:** drop step 7 first, then step 1.
- **The app will not start at all:** say plainly that the live app failed, then open the report screenshots in
  `docs/screenshots/` (for example `12b-counter-sale-entry.png`, `09b-batch-insufficient-stock.png` and
  `11c-order-ready-blocked.png`), which come from the automated browser check. The deck itself has no screenshots.
- **You are asked to show something not in this list:** do it if it is quick and safe, such as a report filter;
  otherwise offer to show it after the questions.

## After the demo

Run `npm run db:seed` again, so the next run starts from the same data.
