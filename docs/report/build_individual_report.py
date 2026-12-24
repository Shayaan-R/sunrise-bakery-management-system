"""Writes one individual report draft (word limit 1500) per group member, in the required format.
Usage: python docs/report/build_individual_report.py
Writes docs/report/Individual_Report_<Name>.docx for every member in docs/TEAM.md.
[[Double brackets]], if any, are highlighted yellow in the document."""
import re
from pathlib import Path
import sys
from docx import Document
from docx.enum.text import WD_COLOR_INDEX

sys.path.insert(0, str(Path(__file__).parent))
import style  # noqa: E402  (the house style shared with the group report)
from docx.enum.text import WD_ALIGN_PARAGRAPH  # noqa: E402
from docx.shared import Pt  # noqa: E402

EXTRA = {'Shayaan Rasheed': {'attended': 30, 'team': 'Leading the group taught me that a plan only works if everyone understands it. In the first sprint I assumed the others would read the architecture notes; in practice they built faster once I walked each of them through one complete change, from the page to the service method.', 'problem': 'Three-week sprints were right for the modules, but Sprint 3 was tight because production depended on inventory work that finished late in Sprint 2.', 'diagram': 'Drawing the production activity diagram showed that the ingredient check is needed twice, when the batch is started and when it is finalised, before any code was written.', 'teamwork': "When Mohamed's inventory work ran late, we agreed the consume and usable method signatures in one meeting, so I could build production against them while he finished.", 'differently': 'If I did the project again, I would agree all the shared method signatures in the design phase, and spend more time pairing with each member at the start of Sprint 1.'}, 'Ismail Firushan Mohamed': {'attended': 29, 'team': "I learned that a small module still depends on everyone else. My counter sales screen could only be finished once product stock was being added by production, so I had to plan my work around Shayaan's and keep checking that our assumptions matched.", 'problem': 'I missed the test review on 23 November and sent my update in writing; it worked, but I lost the chance to discuss two walk-through issues in person.', 'diagram': 'The counter sale activity diagram made it clear that the sale, its items and the stock reduction must be saved together or not at all, which is how I built it.', 'teamwork': 'In Sprint 1 I asked in the Monday meeting how availability should be worked out instead of guessing; the label we agreed is now used on three screens.', 'differently': "If I did the project again, I would write my own tests while building each screen, and review another member's module during every sprint, not only at the end.", 'initiative': 'Initiatives. In the peer walk-through on 20 November I tested the customer orders module as Sales Staff and reported two unclear error messages, which Ahmed then reworded.'}, 'Mohamed Shafie': {'attended': 29, 'team': 'Inventory sat in the middle of the system, so I learned that being late on one part blocks others. Publishing a small working piece first, deliveries before adjustments, let production start earlier.', 'problem': 'Sprint 2 was the busiest sprint and my estimate was too optimistic; I missed the review on 7 September and sent my update in writing.', 'diagram': "The ER diagram helped me see that an ingredient's total must always equal the sum of its batches, which became test TC-28.", 'teamwork': 'When the report totals did not match at first, I asked Firushan how sales were recorded, and we found that collected orders also had to count as sales.', 'differently': 'If I did the project again, I would split my backlog items into smaller pieces so the group could see my progress earlier in each sprint.', 'initiative': 'Initiatives. I checked every report total against the recorded sales, orders and batches in the sample data before the Sprint 5 review.'}, 'Ahmed Razan Ali Naseer': {'attended': 30, 'team': 'As Scrum Master I learned that my main job was removing blockers, not tracking tasks. The meetings went best when they were short and every owner said what was blocking them.', 'problem': 'Testing was planned as a separate sprint at the end, which put a lot of work on me in November; testing each module in its own sprint would have spread it out.', 'diagram': 'Drawing the order fulfilment activity diagram exposed a missing path, cancelling an order after its products had been set aside, before any code was written for it.', 'teamwork': 'Writing the minutes the same day meant that when a decision was questioned later, such as when orders take stock, we could point to what had been agreed.', 'differently': 'If I did the project again, I would write the manual test cases for each module in the sprint that built it, and ask each owner to write the automated tests for their own rules.'}}

MEMBERS = [
    {
        "name": "Shayaan Rasheed", "id": "25046929", "role": "project lead",
        "scrum": "As project lead I kept the backlog in order of priority and made sure each sprint started from work the next module depended on.",
        "contributions": [
            "Ideas and background work. I proposed building SBMS as one web application with Next.js, a MySQL database and shadcn/ui components, so that the screens, the business rules and the database access live in one project. I also pushed for the rule that we build only what the case study asks for.",
            "Solutions offered. I designed the database of 20 tables and proposed that stock is never typed in directly: it changes only when a delivery, a production batch, a sale, an order or an authorised adjustment is saved, and every change writes a stock movement.",
            "Coding. I built the foundation every other module depends on: the database schema and migration, sign-in with hashed passwords, the role and permission table, the administration screens (users, settings and the audit log), the shared layout and form components, and the sample data that simulates 45 days of bakery activity. I also built the production module: recipes with versions, the daily production plan, the ingredient estimate, and batch recording, including the rule that a batch cannot be finalised when ingredients are short. Later I added the account lock-out after five wrong passwords and made every transaction retry when two requests take the same new reference.",
            "Initiatives. I set up the shared code base and the way a change flows from a page to a server action to a service class, so that each member could build their module the same way.",
        ],
    },
    {
        "name": "Ismail Firushan Mohamed", "id": "25050143", "role": "developer",
        "scrum": "As a developer I owned two modules and delivered them in Sprints 1 and 4.",
        "contributions": [
            "Ideas and background work. I analysed the parts of the case study about the product catalogue and counter sales, and turned them into backlog items: unique product codes, categories, active and inactive products, prices that only authorised users may change, and sales whose total always comes from the current prices.",
            "Solutions offered. I suggested showing availability as a plain label (In stock, Low stock, Out of stock, Inactive) calculated from the finished-product stock, so that sales staff and customers see the same answer, and recording a price change in the audit log together with the old and the new price. After the walk-through I proposed laying the counter out as product tiles with photos, the way most bakery tills work, so that a sale takes a few taps.",
            "Coding. I built the product catalogue: adding, editing, searching, filtering and deactivating products, managing categories, uploading product photos, and restricting and auditing price changes. I built the counter sales screen as a touch-screen till: tapping product tiles to add them, adjusting quantities with minus and plus buttons, calculating the total from the current prices, recording the payment method, and reducing product stock in the same transaction, so that a sale is refused if any product is short. When we found that two tills could both sell the last item, I changed the stock method to reduce stock in one conditional update, so only one of the two sales succeeds.",
            EXTRA["Ismail Firushan Mohamed"]["initiative"],
        ],
    },
    {
        "name": "Mohamed Shafie", "id": "25046932", "role": "developer",
        "scrum": "As a developer I owned two modules and delivered them in Sprints 2 and 5.",
        "contributions": [
            "Ideas and background work. I analysed the inventory part of the case study: ingredients with a unique code, unit and reorder level, suppliers, deliveries with batch numbers and expiry dates, and the requirement to warn about low stock and near-expiry batches.",
            "Solutions offered. I suggested storing every delivery line as an ingredient batch with its own expiry date and always using the batch that expires first, which is what lets the system warn about expired stock and refuse to use it in production.",
            "Coding. I built ingredient and supplier management: suppliers, ingredients, deliveries, batches and expiry, stock adjustments and write-offs with a reason, low-stock and expiry warnings, and the stock movement history. I also built the manager dashboard and the nine reports: daily and monthly sales, best sellers, pending orders, stock levels, near expiry, production, wastage and supplier deliveries, with filters by date, category and status, and a CSV download for each report so the manager can analyse the figures in a spreadsheet.",
            EXTRA["Mohamed Shafie"]["initiative"],
        ],
    },
    {
        "name": "Ahmed Razan Ali Naseer", "id": "25046914", "role": "Scrum Master, QA and documentation lead",
        "scrum": "As Scrum Master I ran the sprint meetings, kept the backlog visible to everyone and followed up on anything that was blocking a member.",
        "contributions": [
            "Ideas and background work. I read the case study line by line and turned it into a checklist of users, requirements, business rules and assumptions, which became our backlog.",
            "Solutions offered. I proposed the order status sequence (Received, Confirmed, In Preparation, Ready for Collection, Collected or Cancelled) as a fixed list of allowed changes, and the rule that staff tick each item as prepared before an order can be Ready for Collection.",
            "Coding. I built customer orders and special requests: unique references, totals from current prices, the special order fields for size, flavour and design notes, the status changes, the preparation check, cancellation by a manager with a reason, and the customer area where customers place orders and follow their status.",
            "Testing and documents. I planned the testing around the requirements: 24 manual test cases, each carried out as the role that does the job, with a screenshot as evidence, backed by 39 automated business-rule tests and a browser check of every page for every role. I produced the diagrams and put together the group report.",
        ],
    },
]


def build(m):
    x = EXTRA[m["name"]]
    doc = Document()

    def write(text, style="Normal"):
        p = doc.add_paragraph(style=style)
        for part in re.split(r"(\[\[.*?\]\])", text):
            if part:
                run = p.add_run(part[1:-1] if part.startswith("[[") else part)
                if part.startswith("[["):
                    run.font.highlight_color = WD_COLOR_INDEX.YELLOW

    # Cover page in the house style: centred details, bold labels, 24 pt.
    for _ in range(9):
        doc.add_paragraph()
    for label, value in [("Module Name: ", style.MODULE_NAME), ("Module Code: ", style.MODULE_CODE), ("Individual Report", " - Sunrise Bakery Management System"),
                         ("Student Name: ", m["name"]), ("Student ID: ", m["id"])]:
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_after = Pt(0)
        bold = p.add_run(label)
        bold.bold, bold.font.size = True, Pt(24)
        rest = p.add_run(value)
        rest.font.size, rest.bold = Pt(24), label == "Individual Report"
    note = doc.add_paragraph()
    note.alignment = WD_ALIGN_PARAGRAPH.CENTER
    note.paragraph_format.space_before = Pt(24)
    note.add_run("Mock project: names, dates, meetings and reflections are sample content.")
    doc.add_page_break()

    doc.add_heading("Attending team meetings", 1)
    write(f"Our group of four worked on the project from June to 24 December 2026, in a four-week analysis phase, a four-week design phase, five three-week implementation sprints, two weeks of testing and just over four weeks of review. We held 30 meetings, one every Monday for about an hour. From June to mid-September they were online on Microsoft Teams, and from the start of term they were in person on campus. I attended {x['attended']} of them.")
    minutes = "As Scrum Master, I took the minutes" if m["name"] == "Ahmed Razan Ali Naseer" else "Ahmed Razan, our Scrum Master, took the minutes"
    write(minutes + " and shared them in our OneDrive folder the same day. Work was distributed by module: each member owned one or two areas of the system, and at the start of each sprint we went through the backlog and agreed which items each owner would finish. The items were cards on a shared Trello board with the owner's name, and each Monday every owner said what they had finished, what was next and what was blocking them.")
    write("When there was a problem we raised it in the meeting, looked at the case study together to see what it actually asked for, and agreed one answer before anyone carried on. A good example was deciding when a customer order should take products out of stock. We settled on the moment the order becomes Ready for Collection, because that is when the products are set aside. Another was whether expired ingredients should count as available stock; we agreed they should not, so a batch can never be planned on ingredients that cannot be used.")

    doc.add_heading("Contributions made to project", 1)
    write(f"My role in the group was {m['role']}.")
    for text in m["contributions"]:
        write(text)

    doc.add_heading("Things learnt from the project", 1)
    write(x["team"])
    write("Contributing to the assignment, I found that the requirements, diagrams, test evidence and report took as much effort as the programming, and each of them exposed mistakes in the others.")
    write(f"Working under the Scrum framework was new to me. {m['scrum']} Short sprints with a working system at the end of each one suited this project, because the modules depend on each other and we could test each dependency as soon as it existed. {x['problem']}")
    write("The module has benefited me in four areas:")
    for item in [
        "Software development methodologies. I now understand in practice why an iterative approach suits a project where requirements need interpreting, and what a plan-driven approach would have cost us if a misunderstanding had only been found at the end.",
        f"Diagramming. I learned to use use case, activity, class and ER diagrams as working tools that the whole group can check before code is written. {x['diagram']}",
        "Enterprise systems. SBMS is a small enterprise system: several roles share one database, and a single event such as finishing a batch updates stock, production records and reports together. I learned why transactions, constraints, access control and audit trails are essential when a business relies on the data.",
        f"Teamwork. I learned to divide work by dependency and to ask for a decision instead of assuming one. {x['teamwork']}",
    ]:
        write(item, "List Bullet")
    write(x["differently"])

    out = Path(__file__).parent / f"Individual_Report_{m['name'].replace(' ', '_')}.docx"
    style.apply(doc, "Individual Report", f"{m['name']} - {m['id']}")
    doc.save(out)
    words = sum(len(p.text.split()) for p in doc.paragraphs)
    print("written", out.name, "words", words)


for member in MEMBERS:
    build(member)
