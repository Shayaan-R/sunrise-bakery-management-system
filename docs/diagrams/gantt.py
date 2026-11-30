"""Project schedule (Gantt chart) for the report."""
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib import font_manager
from matplotlib.patches import Patch

for f in font_manager.findSystemFonts():
    if "Inter-" in f or "Inter.ttc" in f:
        font_manager.fontManager.addfont(f)
plt.rcParams["font.family"] = "Inter"

PHASE = {
    "Analysis": "#9DB7D5",
    "Design": "#5B86B5",
    "Implementation": "#1F3A5F",
    "Testing": "#B7791F",
    "Review / handover": "#64748B",
}
# (task, phase, first week, last week); weeks are 1-based and inclusive, halves allowed
TASKS = [
    ("Case study review, stakeholders, requirements", "Analysis", 1, 2),
    ("Requirements baseline & prioritisation (MoSCoW)", "Analysis", 2, 2),
    ("Use case & activity models", "Design", 3, 3),
    ("Database design (ERD) & class model", "Design", 3, 4),
    ("UI wireframes & architecture", "Design", 4, 4),
    ("Sprint 1: auth, roles, products, suppliers", "Implementation", 5, 6),
    ("Sprint 2: ingredients, deliveries, recipes, production", "Implementation", 7, 8),
    ("Sprint 3: orders, counter sales, customer portal", "Implementation", 8, 9),
    ("Sprint 4: dashboard, reports, audit log", "Implementation", 10, 10),
    ("Scope review, system settings, shadcn/ui screens", "Implementation", 11, 11),
    ("Automated browser tests & defect fixing", "Testing", 9, 11),
    ("Report writing, demo preparation", "Review / handover", 11, 12),
]
MILESTONES = [(4.5, "M1 Design signed off", "center"), (11.5, "M2 Feature complete", "right"), (12.5, "M3 Submission", "center")]

fig, ax = plt.subplots(figsize=(10, 4.2), dpi=200)
for i, (name, phase, a, b) in enumerate(TASKS):
    ax.barh(i, b - a + 1 - 0.08, left=a - 0.5 + 0.04, height=0.62, color=PHASE[phase])
ax.set_yticks(range(len(TASKS)), [t[0] for t in TASKS], fontsize=8.6)
ax.invert_yaxis()
ax.set_xlim(0.5, 12.5)
ax.set_xticks(range(1, 13), [f"W{w}" for w in range(1, 13)], fontsize=8.6)
ax.tick_params(length=0, pad=6)
for w in range(1, 13):
    ax.axvline(w, color="#E5E7EB", lw=0.7, zorder=0)
for x, label, ha in MILESTONES:
    last = x >= 12.5
    ax.axvline(x, color="#C0504D" if not last else "#B0B0B0", ls="--", lw=1.1, zorder=3)
    ax.text(x - (0.06 if ha == "right" else 0), -0.95, label, ha=ha, va="bottom", fontsize=8.4, color="#C0504D")
for s in ("top", "right", "left"):
    ax.spines[s].set_visible(False)
ax.spines["bottom"].set_color("#111827")
ax.set_ylim(len(TASKS) - 0.4, -1.0)
ax.legend(handles=[Patch(color=c, label=p) for p, c in PHASE.items()], loc="upper center",
          bbox_to_anchor=(0.32, -0.12), ncol=5, frameon=False, fontsize=8.6, handlelength=2.2)
fig.tight_layout()
fig.savefig("gantt.png", facecolor="white")
print("gantt.png written")
