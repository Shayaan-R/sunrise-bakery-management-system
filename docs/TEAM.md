# Team

The group, each member's role and the parts of SBMS they own. The group report and the individual reports are
generated from this split (`docs/report/build_report.py`, `docs/report/build_individual_report.py`).

| Member | Student ID | Name | Role | Owns |
|---|---|---|---|---|
| A | 25046929 | Shayaan Rasheed | Project lead | WP0 foundation, WP3 production |
| B | 25050143 | Ismail Firushan Mohamed (Firushan) | Developer | WP1 product catalogue, WP5 counter sales |
| C | 25046932 | Mohamed Shafie | Developer | WP2 ingredients and suppliers, WP6 dashboard and reports |
| D | 25046914 | Ahmed Razan Ali Naseer | Scrum master, QA and documentation | WP4 customer orders, WP7 testing, D1-D3 documents |

## Work packages

| WP | Area | Main files | Owner |
|---|---|---|---|
| WP0 | Foundation: database schema, sign-in, roles and permissions, administration (users, settings, audit log), layout and shared components, sample data | `prisma/`, `src/lib/`, `src/middleware.ts`, `src/services/AdminService.ts`, `src/app/(staff)/admin/`, `src/app/login/`, `src/app/register/`, `src/app/(staff)/layout.tsx`, `src/components/` | Shayaan |
| WP1 | Product catalogue: products, categories, prices, availability | `src/services/ProductService.ts`, `src/app/(staff)/products/` | Firushan |
| WP2 | Ingredients and suppliers: suppliers, ingredients, deliveries, batches and expiry, stock adjustments, stock movements | `src/services/InventoryService.ts`, `src/app/(staff)/inventory/` | Mohamed Shafie |
| WP3 | Production: recipes, daily plan, ingredient estimate, batch recording | `src/services/ProductionService.ts`, `src/app/(staff)/production/` | Shayaan |
| WP4 | Customer orders and special requests, customer area | `src/services/OrderService.ts`, `src/app/(staff)/orders/`, `src/app/shop/` | Ahmed Razan |
| WP5 | Counter sales | `src/services/SalesService.ts`, `src/app/(staff)/sales/` | Firushan |
| WP6 | Manager dashboard and reports | `src/services/ReportService.ts`, `src/app/(staff)/dashboard/`, `src/app/(staff)/reports/` | Mohamed Shafie |
| WP7 | Testing: business-rule tests, browser check, test evidence | `tests/` | Ahmed Razan |
| D1-D3 | Analysis, diagrams, group report | `docs/diagrams/`, `docs/report/` | Ahmed Razan |

`src/app/actions.ts` is shared: each owner adds the actions for their own area.

## Sprints

The project ran from 1 June 2026 to 24 December 2026.

| Sprint | Dates | Goal | Lead |
|---|---|---|---|
| Analysis | 1 Jun - 28 Jun 2026 | Case study analysis, requirements, business rules, assumptions, backlog | Ahmed Razan |
| Design | 29 Jun - 26 Jul 2026 | Architecture, use case, activity and class diagrams, database design, screen layout | Shayaan |
| Sprint 1 | 27 Jul - 16 Aug 2026 | Database, sign-in, roles, product catalogue | Shayaan, Firushan |
| Sprint 2 | 17 Aug - 6 Sep 2026 | Ingredients, suppliers, deliveries, batches, stock movements | Mohamed Shafie |
| Sprint 3 | 7 Sep - 27 Sep 2026 | Recipes, production planning, batch recording | Shayaan |
| Sprint 4 | 28 Sep - 18 Oct 2026 | Customer orders, special orders, customer area, counter sales | Ahmed Razan, Firushan |
| Sprint 5 | 19 Oct - 8 Nov 2026 | Dashboard, reports, administration | Mohamed Shafie, Shayaan |
| Testing | 9 Nov - 22 Nov 2026 | Business-rule tests, browser check, defect fixing | Ahmed Razan |
| Review and handover | 23 Nov - 24 Dec 2026 | Requirement check against the case study, report, demonstration | All |
