"""Writes the individual report draft (word limit 1500) in the required format.
Usage: python docs/report/build_individual_report.py
[[Double brackets]] mark facts only the student knows; they are highlighted yellow in the document."""
import re
from pathlib import Path
from docx import Document
from docx.enum.text import WD_COLOR_INDEX

doc = Document()


def write(text, style="Normal"):
    p = doc.add_paragraph(style=style)
    for part in re.split(r"(\[\[.*?\]\])", text):
        if part:
            run = p.add_run(part[1:-1] if part.startswith("[[") else part)
            if part.startswith("[["):
                run.font.highlight_color = WD_COLOR_INDEX.YELLOW


doc.add_heading("Individual Report", 0)
write("Systems Development Group Project (UFCF7S-30-2): Sunrise Bakery Management System")
write("Name: [[Full name]]    Student ID: [[ID]]    Group: [[Group number]]")

doc.add_heading("Attending team meetings", 1)
write("Our group of four held [[number]] meetings during the project. [[Say how they were held: in person after class, online calls, or a mix, and roughly how long each one lasted.]] I attended [[number]] of them.")
write("[[Name]] usually took the meeting minutes and shared them in [[where: group chat, shared document]] afterwards. Work was distributed at the start of each sprint. We went through the backlog, which was our list of requirements from the case study, and each member took the items they were going to finish before the next meeting. [[Describe how this usually worked in practice in your group.]]")
write("When there was a problem we raised it in the meeting, looked at the case study together to see what it actually asked for, and agreed one answer before anyone carried on. A good example was deciding when a customer order should take products out of stock. We settled on the moment the order becomes Ready for Collection, because that is when the products are set aside. [[Add one more issue your group solved in a meeting and how.]]")

doc.add_heading("Contributions made to project", 1)
write("My main contribution was the design and development of the system itself. [[Adjust this section so that it states exactly what you did yourself.]]")
write("Ideas and background work. I read the case study line by line and turned it into a checklist of users, business rules and screens, which became our backlog. I proposed building the system as a web application with Next.js, a MySQL database and shadcn/ui components, because one project could then hold the screens, the business rules and the database access. I also pushed for the rule that we build only what the case study asks for, after an earlier version of our system had grown features nobody had requested.")
write("Solutions offered. The hardest part of the project was stock. I proposed that stock should never be typed in directly: it changes only when a delivery, a production batch, a sale, an order or an authorised adjustment is saved, and every change writes a stock movement. I also suggested storing ingredients as batches with expiry dates and always using the batch that expires first, which is what lets the system warn about expired and near-expiry stock and refuse to use expired ingredients.")
write("Coding. I worked on the database schema of 19 tables and on the service classes that hold the business rules: products, inventory, production, orders, sales, reports and administration. This includes the rule that a batch cannot be finalised when ingredients are short, the fixed sequence of order statuses, the check that every item is prepared before an order is Ready for Collection, and role-based access for the six types of user. I built the screens for the six areas in the case study and the sample data that simulates 45 days of bakery activity.")
write("Initiatives. I set up the Git repository and the automated tests, 28 business-rule tests and 12 browser checks, so that we could prove each requirement instead of only saying it worked. I also wrote the script that draws our ER and class diagrams from the real code, so the diagrams in the report cannot drift away from the system.")

doc.add_heading("Things learnt from the project", 1)
write("Working as a team taught me that being clear matters more than being fast. Early on I built things before the group had agreed what the case study meant, and some of that work had to be removed. Once we wrote our assumptions down and checked them together, less work was wasted. [[Add your own honest reflection on how the team worked together.]]")
write("Contributing towards the assignment showed me how much of a software project is not code. Requirements, diagrams, test evidence and the report took as much effort as the programming, and each one exposed mistakes in the others. Writing the test for 'Ready for Collection before preparation' is what made us define exactly what 'preparation confirmed' means.")
write("Working under the Scrum framework was new to me. Short sprints with a working system at the end of each one suited this project, because the modules depend on each other and we could test each dependency as soon as it existed. The backlog kept us focused on the case study, and reviews were the point where we noticed and removed extras. [[Mention your own role in Scrum, and anything that did not work well, such as sprint length or attendance.]]")
write("The module has benefited me in four areas:")
for item in [
    "Software development methodologies. I now understand in practice why an iterative approach suits a project where requirements need interpreting, and what a plan-driven approach would have cost us if a misunderstanding had only been found at the end.",
    "Diagramming. I learned to use use case, activity, class and ER diagrams as working tools. Drawing the order activity diagram exposed a missing path, cancelling an order after stock had been set aside, before any code was written for it.",
    "Enterprise systems. SBMS is a small enterprise system: several roles share one database, and a single event such as finishing a batch updates stock, production records and reports together. I learned why transactions, constraints, access control and audit trails are essential when a business relies on the data.",
    "Teamwork. I learned to divide work by dependency, to ask for a decision instead of assuming one, and to keep evidence of what each person did. [[Add a personal example.]]",
]:
    write(item, "List Bullet")
write("If I did the project again, I would agree the scope and the assumptions in the first week, write the tests alongside each feature, and share the coding more evenly so that every member understands every module.")

out = Path(__file__).parent / "Individual_Report_Shayaan.docx"
doc.save(out)
words = sum(len(p.text.split()) for p in doc.paragraphs)
print("written", out, "words", words)
