"""Builds every diagram in the project report from the real project files, using Graphviz.

The ER diagram is read from prisma/schema.prisma and the class diagram reads the method names from
src/services, so the diagrams always match the code.   Usage: python docs/diagrams/build.py
"""
import re
import subprocess
from pathlib import Path

HERE = Path(__file__).parent
ROOT = HERE.parent.parent
FONT = 'fontname="Helvetica"'
HEAD = f'graph [{FONT}, fontsize=11, bgcolor="white", pad=0.3];\n node [{FONT}, fontsize=10];\n edge [{FONT}, fontsize=9];\n'


def render(name, dot):
    (HERE / f"{name}.dot").write_text(dot, encoding="utf-8")
    subprocess.run(["dot", "-Tpng", "-Gdpi=170", str(HERE / f"{name}.dot"), "-o", str(HERE / f"{name}.png")], check=True, cwd=HERE)
    print("built", name)


# ---------- read the schema ----------
def read_schema():
    text = (ROOT / "prisma/schema.prisma").read_text()
    models = {}
    for name, body in re.findall(r"model (\w+) \{(.*?)\n\}", text, re.S):
        table = re.search(r'@@map\("(\w+)"\)', body).group(1)
        fields, relations = [], []
        for line in body.splitlines():
            m = re.match(r"\s+(\w+)\s+(\w+)(\[\])?(\?)?\s*(.*)", line)
            if not m or line.strip().startswith("@@"):
                continue
            fname, ftype, is_list, optional, attrs = m.groups()
            rel = re.search(r"@relation\(fields: \[(\w+)\], references: \[(\w+)\]", attrs)
            if rel:
                relations.append((rel.group(1), ftype))
            if is_list or re.search(rf"model {ftype} ", text):
                continue
            column = (re.search(r'@map\("(\w+)"\)', attrs) or [None, fname])[1]
            fields.append({"name": fname, "column": column, "type": ftype, "optional": bool(optional), "pk": "@id" in attrs, "unique": "@unique" in attrs})
        models[name] = {"table": table, "fields": fields, "relations": relations}
    for model in models.values():
        fks = {field for field, _ in model["relations"]}
        for f in model["fields"]:
            f["fk"] = f["name"] in fks
    return models


MODELS = read_schema()


def erd():
    out = ["digraph ERD {", HEAD, 'rankdir=LR; nodesep=0.35; ranksep=1.1; node [shape=plaintext];', 'edge [color="#444444", arrowsize=0.9];']
    for name, model in MODELS.items():
        rows = "".join(
            f'<TR><TD ALIGN="LEFT" PORT="{f["name"]}">{"<B>" if f["pk"] else ""}{f["column"]}{"</B>" if f["pk"] else ""}</TD>'
            f'<TD ALIGN="LEFT"><FONT COLOR="#555555">{f["type"]}{"?" if f["optional"] else ""}</FONT></TD>'
            f'<TD ALIGN="LEFT">{"PK" if f["pk"] else "FK" if f["fk"] else "UQ" if f["unique"] else " "}{" UQ" if f["fk"] and f["unique"] else ""}</TD></TR>'
            for f in model["fields"])
        out.append(f'{name} [label=<<TABLE BORDER="1" CELLBORDER="0" CELLSPACING="0" CELLPADDING="3"><TR><TD COLSPAN="3" BGCOLOR="#E6E6E6"><B>{model["table"]}</B></TD></TR>{rows}</TABLE>>];')
    for name, model in MODELS.items():
        for field, parent in model["relations"]:
            one_to_one = next(f for f in model["fields"] if f["name"] == field)["unique"]
            optional = next(f for f in model["fields"] if f["name"] == field)["optional"]
            out.append(f'{parent} -> {name} [dir=both, arrowtail={"teeodot" if optional else "teetee"}, arrowhead={"teeodot" if one_to_one else "crowodot"}];')
    out.append("}")
    render("erd", "\n".join(out))


def uml_class(name, attributes, methods, stereotype=None, fill="#FFFFFF"):
    def rows(items):
        return "".join(f'<TR><TD ALIGN="LEFT">{i}</TD></TR>' for i in items) or '<TR><TD> </TD></TR>'
    title = (f"&laquo;{stereotype}&raquo;<BR/>" if stereotype else "") + f"<B>{name}</B>"
    return (f'{name} [shape=plaintext, label=<<TABLE BORDER="1" CELLBORDER="0" CELLSPACING="0" CELLPADDING="2" BGCOLOR="{fill}">'
            f'<TR><TD BGCOLOR="#E6E6E6">{title}</TD></TR><HR/>{rows(attributes)}<HR/>{rows(methods)}</TABLE>>];')


def class_domain():
    """Domain classes (the Prisma models) with their attributes and associations."""
    out = ["digraph Domain {", HEAD, "rankdir=LR; nodesep=0.3; ranksep=1.0;", 'edge [color="#444444", arrowhead=none];']
    for name, model in MODELS.items():
        attrs = [f'{"+ " if not f["fk"] else "# "}{f["name"]}: {f["type"]}{"?" if f["optional"] else ""}' for f in model["fields"]]
        out.append(uml_class(name, attrs, []))
    for name, model in MODELS.items():
        for field, parent in model["relations"]:
            f = next(x for x in model["fields"] if x["name"] == field)
            out.append(f'{parent} -> {name} [taillabel="{"0..1" if f["optional"] else "1"}", headlabel="{"0..1" if f["unique"] else "*"}", labeldistance=1.6];')
    out.append("}")
    render("class_domain", "\n".join(out))


def class_services():
    """Service classes with the methods found in src/services, and the domain classes each one works on."""
    uses = {
        "AdminService": ["User", "SystemSetting", "AuditLog", "Customer"],
        "ProductService": ["Product", "ProductCategory", "StockMovement"],
        "InventoryService": ["Supplier", "Ingredient", "IngredientDelivery", "IngredientBatch", "StockMovement"],
        "ProductionService": ["Recipe", "RecipeIngredient", "ProductionBatch", "ProductionIngredientUsage"],
        "OrderService": ["Customer", "CustomerOrder", "OrderItem"],
        "SalesService": ["Sale", "SaleItem"],
        "ReportService": [],
    }
    calls = [("ProductService", "AdminService"), ("InventoryService", "AdminService"), ("OrderService", "AdminService"), ("ProductionService", "InventoryService"),
             ("ProductionService", "ProductService"), ("OrderService", "ProductService"), ("SalesService", "ProductService"), ("ReportService", "InventoryService")]
    out = ["digraph Services {", HEAD, "rankdir=TB; nodesep=0.35; ranksep=0.9;"]
    for service in uses:
        source = (ROOT / f"src/services/{service}.ts").read_text()
        methods = [f'{"- " if private else "+ "}{name}()' for private, name in re.findall(r"^  (private )?static (?:async )?(\w+)\(", source, re.M)]
        out.append(uml_class(service, [], methods, "service"))
    out.append(uml_class("Actor", ["+ id: Int", "+ role: Role", "+ name: String"], [], "type"))
    out.append(uml_class("Permissions", ["+ PERMISSIONS: Role[] per action"], ["+ can(role, permission)", "+ assertCan(actor, permission)", "+ requireUser(permission)"], "module lib/auth"))
    out.append(uml_class("ServerActions", [], ["+ one action per form", "+ run(fn): ActionResult"], "module app/actions"))
    entities = sorted({e for list_ in uses.values() for e in list_})
    for e in entities:
        out.append(f'{e} [shape=box, style=filled, fillcolor="#F7F7F7", label="{e}"];')
    out.append("{rank=same; " + "; ".join(entities) + ";}")
    out.append("{rank=same; " + "; ".join(uses) + ";}")
    for service in uses:
        out.append(f'ServerActions -> {service} [style=dashed, arrowhead=open];')
        out.append(f'{service} -> Permissions [style=dashed, arrowhead=open, constraint=false, color="#888888"];')
        for e in uses[service]:
            out.append(f'{service} -> {e} [arrowhead=open];')
    for a, b in calls:
        out.append(f'{a} -> {b} [style=dashed, arrowhead=open, constraint=false, label="uses"];')
    out.append('ServerActions -> Actor [style=dashed, arrowhead=open, constraint=false];')
    out.append("}")
    render("class_services", "\n".join(out))


def architecture():
    render("architecture", f"""digraph Architecture {{
{HEAD} rankdir=TB; nodesep=0.4; ranksep=0.55; compound=true; node [shape=box, style="rounded,filled", fillcolor="#FFFFFF"];
subgraph cluster_client {{ label="Client: web browser"; style=rounded; color="#888888";
  staff [label="Staff screens\\n(Administrator, Manager, Production,\\nSales, Inventory)"]; shop [label="Customer shop\\n(when customer access is on)"]; }}
subgraph cluster_server {{ label="Application server: Next.js (TypeScript)"; style=rounded; color="#888888";
  mw [label="middleware.ts\\nrequires a valid session cookie"];
  pages [label="Pages (server components)\\nsrc/app: read data, check role, render shadcn/ui"];
  forms [label="Form components (client)\\nsrc/components/forms.tsx"];
  actions [label="Server actions\\nsrc/app/actions.ts"];
  services [label="Service classes: business rules, validation (zod),\\npermissions and transactions\\nAdmin, Product, Inventory, Production, Order, Sales, Report"];
  lib [label="lib: auth.ts (sessions, role matrix),\\ndb.ts (Prisma client), utils.ts"];
  prisma [label="Prisma ORM\\nschema.prisma, migrations"]; }}
db [shape=cylinder, label="MySQL database\\n20 tables with keys,\\nunique constraints, indexes"];
staff -> mw; shop -> mw; mw -> pages [label="HTTPS request"]; pages -> forms [label="renders"]; forms -> actions [label="form data"];
actions -> services [label="signed-in user + input"]; pages -> services [label="reports, alerts"]; services -> lib; services -> prisma [label="queries in\\ntransactions"]; pages -> prisma [label="read-only lists"]; prisma -> db [label="SQL"];
}}""")


def actor_image():
    """A plain stick figure used for the actors in the use case diagram."""
    from PIL import Image, ImageDraw
    img = Image.new("RGBA", (60, 90), (255, 255, 255, 0))
    d = ImageDraw.Draw(img)
    d.ellipse((20, 4, 40, 24), outline="black", width=3)
    for line in [(30, 24, 30, 56), (10, 36, 50, 36), (30, 56, 12, 84), (30, 56, 48, 84)]:
        d.line(line, fill="black", width=3)
    img.save(HERE / "actor.png")


def usecase():
    actor_image()
    cases = {
        "Manage user accounts and roles": ["Administrator"], "Change system settings": ["Administrator"], "View audit log": ["Administrator"],
        "View dashboard and reports": ["Administrator", "Bakery Manager"],
        "Maintain product catalogue\\nand prices": ["Bakery Manager"], "Register suppliers": ["Bakery Manager"], "Maintain recipes": ["Bakery Manager"],
        "Prepare daily production plan": ["Bakery Manager"], "Cancel customer order": ["Bakery Manager"],
        "View production plan": ["Production Staff"], "Record batch output,\\ningredient usage and waste": ["Production Staff"], "Confirm order item prepared": ["Production Staff", "Sales Staff"],
        "Record counter sale": ["Sales Staff"], "Check product availability": ["Sales Staff", "Customer"], "Create customer order\\nor special order": ["Sales Staff", "Customer"], "Update order status": ["Sales Staff"],
        "Maintain ingredients": ["Inventory Staff"], "Receive ingredient delivery": ["Inventory Staff"], "Monitor low stock and expiry": ["Inventory Staff", "Bakery Manager"], "Record stock adjustment": ["Inventory Staff"],
        "Register and sign in": ["Customer"], "View own order status": ["Customer"],
    }
    left = ["Administrator", "Bakery Manager", "Production Staff"]
    right = ["Sales Staff", "Inventory Staff", "Customer"]
    out = ["digraph UseCase {", HEAD, "rankdir=LR; nodesep=0.18; ranksep=1.6; edge [arrowhead=none, color=\"#444444\"];"]
    for a in left + right:
        out.append(f'"{a}" [shape=none, image="actor.png", labelloc=b, label="{a}", height=1.5, imagepos=tc, fontsize=11];')
    out.append('subgraph cluster_system { label="Sunrise Bakery Management System"; style=solid; color="#444444"; node [shape=ellipse, style=filled, fillcolor="#FFFFFF"];')
    out += [f'"{c}";' for c in cases] + ['"Check stock against recipe" [style="filled,dashed"]; "Sign in" [style="filled,dashed"];', "}"]
    for case, actors in cases.items():
        for a in actors:
            out.append(f'"{a}" -> "{case}";' if a in left else f'"{case}" -> "{a}";')
    # The included use cases sit in the same column as the others, so the right-hand actors line up beside the system.
    out.append('"Bakery Manager" -> "Check stock against recipe" [style=invis]; "Administrator" -> "Sign in" [style=invis];')
    out.append('"Prepare daily production plan" -> "Check stock against recipe" [style=dashed, arrowhead=open, label="«include»", constraint=false];')
    out.append('"Record batch output,\\ningredient usage and waste" -> "Check stock against recipe" [style=dashed, arrowhead=open, label="«include»", constraint=false];')
    out.append('"View dashboard and reports" -> "Sign in" [style=dashed, arrowhead=open, label="«include»", constraint=false];')
    out.append("}")
    render("usecase", "\n".join(out))


def activity(name, title, lanes, steps, edges):
    """lanes: {lane: [node ids]}; steps: {id: (kind, label)}; kind is action, decision, start, end or note."""
    shape = {"action": 'shape=box, style="rounded,filled", fillcolor="#FFFFFF"', "decision": 'shape=diamond, style=filled, fillcolor="#FFFFFF", height=0.7',
             "start": 'shape=circle, style=filled, fillcolor=black, width=0.22, label=""', "end": 'shape=doublecircle, style=filled, fillcolor=black, width=0.18, label=""',
             "stop": 'shape=box, style="rounded,filled", fillcolor="#EDEDED"'}
    out = [f"digraph {name} {{", HEAD, f'label="{title}"; labelloc=t; rankdir=TB; nodesep=0.45; ranksep=0.45; newrank=true;']
    for lane, ids in lanes.items():
        out.append(f'subgraph "cluster_{lane}" {{ label="{lane}"; style=solid; color="#888888";')
        for i in ids:
            kind, label = steps[i]
            out.append(f'{i} [{shape[kind]}{"" if kind in ("start", "end") else f", label=\"{label}\""}];')
        out.append("}")
    for a, b, label in edges:
        out.append(f'{a} -> {b} [label="{label}"];')
    out.append("}")
    render(name, "\n".join(out))


def activities():
    activity("activity_production", "Production planning and batch recording",
             {"Bakery Manager": ["s", "plan"], "System": ["est", "short", "warn", "check", "refuse", "save"], "Production Staff": ["view", "start", "rec", "e"]},
             {"s": ("start", ""), "plan": ("action", "Select product, target quantity,\\ndate and responsible staff"), "est": ("action", "Estimate ingredient needs\\nfrom the active recipe"),
              "short": ("decision", "Enough usable\\nstock?"), "warn": ("stop", "Show insufficient-stock warning\\non the plan and the batch;\\nstart is refused"), "view": ("action", "View production plan"),
              "start": ("action", "Start batch"), "rec": ("action", "Enter actual quantity, waste\\nand ingredients used"), "check": ("decision", "All ingredients\\navailable?"),
              "refuse": ("stop", "Refuse finalisation,\\nnothing is saved"), "save": ("action", "One transaction: take ingredients\\n(earliest expiry first), save usage and waste,\\nadd output to product stock,\\nstatus Completed"), "e": ("end", "")},
             [("s", "plan", ""), ("plan", "est", ""), ("est", "short", ""), ("short", "warn", "no"), ("short", "view", "yes"), ("warn", "view", "after a delivery"), ("view", "start", ""), ("start", "rec", ""),
              ("rec", "check", ""), ("check", "refuse", "no"), ("refuse", "rec", "correct"), ("check", "save", "yes"), ("save", "e", "")])
    activity("activity_receipt", "Stock receipt (ingredient delivery)",
             {"Inventory Staff": ["s", "enter", "e"], "System": ["valid", "msg", "save", "alerts"]},
             {"s": ("start", ""), "enter": ("action", "Select supplier and date; for each ingredient\\nenter batch number, quantity and expiry date"), "valid": ("decision", "Input valid?"),
              "msg": ("stop", "Show message: quantity not above zero,\\nfuture delivery date, expiry before delivery\\nor duplicate batch number"),
              "save": ("action", "One transaction: save delivery, create one\\nbatch per line, increase ingredient stock,\\nwrite a stock movement per line"), "alerts": ("action", "Recalculate low-stock and\\nnear-expiry warnings"), "e": ("end", "")},
             [("s", "enter", ""), ("enter", "valid", ""), ("valid", "msg", "no"), ("msg", "enter", "correct"), ("valid", "save", "yes"), ("save", "alerts", ""), ("alerts", "e", "")])
    activity("activity_order", "Customer order fulfilment",
             {"Sales Staff or Customer": ["s", "create"], "System": ["valid", "msg", "received", "ready", "block", "deduct", "collected", "e"], "Staff": ["confirm", "prep", "tick", "mark", "hand"], "Bakery Manager": ["cancel"]},
             {"s": ("start", ""), "create": ("action", "Enter items, quantities, collection date and time;\\nfor a special order: size, flavour, design notes"), "valid": ("decision", "Order complete\\nand valid?"),
              "msg": ("stop", "Show message; order not saved"), "received": ("action", "Save order with unique reference and\\ntotal from current prices; status Received"), "confirm": ("action", "Mark as Confirmed"),
              "prep": ("action", "Mark as In Preparation"), "tick": ("action", "Confirm each item as prepared"), "mark": ("action", "Mark as Ready for Collection"), "ready": ("decision", "Every item\\nprepared?"),
              "block": ("stop", "Refuse the status change"), "deduct": ("action", "Take products out of stock;\\nstatus Ready for Collection"), "hand": ("action", "Hand over order; mark as Collected"),
              "collected": ("action", "Status Collected; history kept"), "cancel": ("action", "Cancel with a reason at any open stage;\\naudited, stock returned if set aside"), "e": ("end", "")},
             [("s", "create", ""), ("create", "valid", ""), ("valid", "msg", "no"), ("valid", "received", "yes"), ("received", "confirm", ""), ("confirm", "prep", ""), ("prep", "tick", ""), ("tick", "mark", ""),
              ("mark", "ready", ""), ("ready", "block", "no"), ("block", "tick", ""), ("ready", "deduct", "yes"), ("deduct", "hand", ""), ("hand", "collected", ""), ("collected", "e", ""), ("received", "cancel", "if cancelled")])
    activity("activity_sale", "Counter sale",
             {"Sales Staff": ["s", "pick", "pay", "e"], "System": ["total", "stock", "msg", "save"]},
             {"s": ("start", ""), "pick": ("action", "Choose products and quantities"), "total": ("action", "Show running total\\nfrom current prices"), "pay": ("action", "Choose payment method\\n(recorded only) and save"),
              "stock": ("decision", "Enough product\\nstock?"), "msg": ("stop", "Show which product is short;\\nsale not saved"),
              "save": ("action", "One transaction: save sale with date and\\nstaff member, save items at current prices,\\nreduce product stock, write stock movements"), "e": ("end", "")},
             [("s", "pick", ""), ("pick", "total", ""), ("total", "pay", ""), ("pay", "stock", ""), ("stock", "msg", "no"), ("msg", "pick", "correct"), ("stock", "save", "yes"), ("save", "e", "")])


if __name__ == "__main__":
    architecture()
    usecase()
    activities()
    class_services()
    class_domain()
    erd()
