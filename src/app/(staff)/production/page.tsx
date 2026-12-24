// Module owner: Shayaan Rasheed (25046929). Practice project, written with AI assistance.
import Link from "next/link";
import type { BatchStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireUser, can } from "@/lib/auth";
import { STATUS_LABELS, addDays, fmtDate, isoDate, parseDate, qty, today } from "@/lib/utils";
import { ProductionService } from "@/services/ProductionService";
import { planBatch, saveRecipe, startBatch } from "@/app/actions";
import { Choice, ActionButton, FormField, FormSheet, LineItems, DatePicker } from "@/components/forms";
import { EmptyRow, FilterBar, FilterField, PAGE_SIZE, PageHeader, Pager, Section, SortHead, StatusBadge, TabLinks, type SortTable } from "@/components/layout";
import { readSort, sortRows, type SortDir } from "@/lib/sort";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const TABS = [{ value: "plan", label: "Daily Plan" }, { value: "batches", label: "All Batches" }, { value: "recipes", label: "Recipes" }];
type Params = Record<string, string | undefined>;

export default async function ProductionPage({ searchParams }: { searchParams: Promise<Params> }) {
  const user = await requireUser("production.view");
  const sp = await searchParams;
  const tab = TABS.some((t) => t.value === sp.tab) ? sp.tab! : "plan";
  return (
    <>
      <PageHeader title="Production" description="Daily production plans, batch recording and the recipes used to estimate ingredient needs." />
      <TabLinks base="/production" current={tab} tabs={TABS} />
      {tab === "plan" && <Plan sp={sp} canPlan={can(user.role, "production.plan")} canRecord={can(user.role, "production.record")} />}
      {tab === "batches" && <Batches sp={sp} />}
      {tab === "recipes" && <Recipes sp={sp} canManage={can(user.role, "recipes.manage")} />}
    </>
  );
}

type BatchRow = { id: number; reference: string; productionDate: Date; plannedQty: number; actualQty: number | null; wasteQty: number; status: string; product: { name: string }; staff: { fullName: string } };

/**
 * Batches with the next step on each row. With canRecord, a planned batch can be started from here,
 * unless it is in shortIds (not enough usable ingredients), and a batch in progress links to its output form.
 */
const BATCH_SORT: Record<string, (d: SortDir) => object> = {
  batch: (d) => ({ reference: d }),
  product: (d) => ({ product: { name: d } }),
  planned: (d) => ({ plannedQty: d }),
  actual: (d) => ({ actualQty: d }),
  status: (d) => ({ status: d }),
};
const BATCH_KEYS = Object.keys(BATCH_SORT);

function BatchTable({ table: t, batches, empty, canRecord = false, shortIds = new Set() }: { table: SortTable; batches: BatchRow[]; empty: string; canRecord?: boolean; shortIds?: Set<number> }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <SortHead table={t} column="batch" label="Batch and production date" /><SortHead table={t} column="product" label="Product and responsible staff" /><SortHead table={t} column="planned" label="Planned" align="right" first="desc" />
          <SortHead table={t} column="actual" label="Actual (waste)" align="right" first="desc" /><SortHead table={t} column="status" label="Status" /><TableHead><span className="sr-only">Actions</span></TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {batches.length === 0 && <EmptyRow columns={6} text={empty} />}
        {batches.map((b) => (
          <TableRow key={b.id}>
            <TableCell>
              <Link href={`/production/${b.id}`} className="font-medium underline-offset-4 hover:underline">{b.reference}</Link>
              <p className="text-xs text-muted-foreground">{fmtDate(b.productionDate)}</p>
            </TableCell>
            <TableCell className="min-w-40 whitespace-normal">{b.product.name}<p className="text-xs text-muted-foreground">{b.staff.fullName}</p></TableCell>
            <TableCell className="text-right">{b.plannedQty}</TableCell>
            <TableCell className="text-right">{b.actualQty ?? "-"}{b.status === "COMPLETED" && <span className="text-muted-foreground"> ({b.wasteQty})</span>}</TableCell>
            <TableCell>
              <span className="flex flex-wrap items-center gap-1.5">
                <StatusBadge status={b.status} />
                {shortIds.has(b.id) && <StatusBadge status="Insufficient" />}
              </span>
            </TableCell>
            <TableCell>
              <div className="flex justify-end gap-2">
                {canRecord && b.status === "PLANNED" && (
                  <ActionButton action={startBatch} values={{ id: b.id }} label="Start" disabled={shortIds.has(b.id)} title={shortIds.has(b.id) ? "Not enough ingredients to start this batch" : undefined} />
                )}
                {canRecord && b.status === "IN_PROGRESS" && <Button variant="outline" size="sm" asChild><Link href={`/production/${b.id}`}>Record output</Link></Button>}
                <Button variant="ghost" size="sm" asChild><Link href={`/production/${b.id}`}>Open</Link></Button>
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

async function Plan({ sp, canPlan, canRecord }: { sp: Params; canPlan: boolean; canRecord: boolean }) {
  const date = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? parseDate(sp.date) : today();
  const [batches, requirements, demand, products, staff] = await Promise.all([
    prisma.productionBatch.findMany({ where: { productionDate: date }, include: { product: true, staff: true }, orderBy: { id: "asc" } }),
    ProductionService.requirementsForDate(date),
    ProductionService.demandForDate(date),
    prisma.product.findMany({ where: { isActive: true, recipes: { some: { isActive: true } } }, orderBy: { name: "asc" } }),
    prisma.user.findMany({ where: { isActive: true, role: { in: ["PRODUCTION", "MANAGER"] } }, orderBy: { fullName: "asc" } }),
  ]);
  const short = requirements.filter((r) => r.shortfall > 0);
  const uncovered = demand.filter((d) => d.shortfall > 0);
  // Batches that could not start now because a usable ingredient is short.
  const shortIds = new Set<number>();
  for (const b of batches.filter((b) => b.status === "PLANNED")) {
    if ((await ProductionService.estimate(prisma, b.recipeId, b.plannedQty)).some((r) => r.shortfall > 0)) shortIds.add(b.id);
  }
  const base = { base: "/production", params: sp };
  const batchTable = { ...base, sort: readSort(sp, BATCH_KEYS, { key: "batch", dir: "asc" }) };
  const demandTable = { ...base, sort: readSort(sp, ["demand", "ordered", "instock", "tomake", "needed"], { key: "needed", dir: "desc" }) };
  const needsTable = { ...base, sort: readSort(sp, ["ingredient", "required", "available", "shortfall"], { key: "ingredient", dir: "asc" }) };
  const sortedBatches = sortRows(batches, batchTable.sort, { batch: (b) => b.reference, product: (b) => b.product.name, planned: (b) => b.plannedQty, actual: (b) => b.actualQty, status: (b) => b.status });
  const sortedDemand = sortRows(demand, demandTable.sort, { demand: (d) => d.name, ordered: (d) => d.ordered, instock: (d) => d.inStock, tomake: (d) => d.toMake, needed: (d) => d.shortfall });
  const sortedNeeds = sortRows(requirements, needsTable.sort, { ingredient: (r) => r.name, required: (r) => r.required, available: (r) => r.available, shortfall: (r) => r.shortfall });
  const dayLink = (d: Date) => `/production?tab=plan&date=${isoDate(d)}`;
  return (
    <>
      <Section
        title={`Production plan for ${fmtDate(date)}`}
        description="Products and target quantities for the day."
        action={canPlan && (
          <FormSheet trigger="Add to plan" title="Add a batch to the plan" description="Only active products with a recipe can be planned." action={planBatch} submitLabel="Add to plan">
            <FormField name="productionDate" label="Production date"><DatePicker id="productionDate" name="productionDate" min={isoDate(today())} defaultValue={isoDate(date < today() ? today() : date)} className="w-44" /></FormField>
            <FormField name="productId" label="Product">
              <Choice id="productId" name="productId" defaultValue="" className="w-full" placeholder="Choose a product" options={[...products.map((p) => ({ value: p.id, label: `${p.code} ${p.name}` }))]} />
            </FormField>
            <FormField name="plannedQty" label="Target quantity (units)"><Input id="plannedQty" name="plannedQty" type="number" min="1" step="1" /></FormField>
            <FormField name="staffId" label="Responsible staff member">
              <Choice id="staffId" name="staffId" defaultValue="" className="w-full" placeholder="Choose a staff member" options={staff.map((u) => ({ value: u.id, label: u.fullName }))} />
            </FormField>
          </FormSheet>
        )}
      >
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end gap-2">
            <Button variant="outline" size="lg" asChild><Link href={dayLink(addDays(date, -1))}>Previous day</Link></Button>
            <Button variant="outline" size="lg" asChild><Link href={dayLink(today())}>Today</Link></Button>
            <Button variant="outline" size="lg" asChild><Link href={dayLink(addDays(date, 1))}>Next day</Link></Button>
            <FilterBar clearHref="/production" hidden={{ tab: "plan" }}>
              <FilterField label="Production date"><DatePicker name="date" defaultValue={isoDate(date)} className="w-40" /></FilterField>
            </FilterBar>
          </div>
          <BatchTable table={batchTable} batches={sortedBatches} empty="Nothing is planned for this date." canRecord={canRecord} shortIds={shortIds} />
        </div>
      </Section>

      <Section
        title={`Ordered for ${fmtDate(date)}`}
        description="Open customer orders due on this date, against stock now and batches still to be made. Stock is shared with the counter."
        action={<Button variant="outline" size="sm" asChild><Link href="/orders?tab=open">Open orders</Link></Button>}
      >
        <div className="flex flex-col gap-4">
          {uncovered.length > 0 && (
            <Alert variant="destructive">
              <AlertTitle>Orders not covered by this plan</AlertTitle>
              <AlertDescription>{uncovered.map((d) => `${d.name}: ${d.shortfall} more needed`).join("; ")}. {canPlan ? "Add a batch to the plan or check the orders." : "Tell the Bakery Manager."}</AlertDescription>
            </Alert>
          )}
          <Table>
            <TableHeader>
              <TableRow><SortHead table={demandTable} column="demand" label="Product" /><SortHead table={demandTable} column="ordered" label="Ordered" align="right" first="desc" /><SortHead table={demandTable} column="instock" label="In stock now" align="right" first="desc" /><SortHead table={demandTable} column="tomake" label="Still to be made" align="right" first="desc" /><SortHead table={demandTable} column="needed" label="More needed" align="right" first="desc" /><TableHead>Status</TableHead></TableRow>
            </TableHeader>
            <TableBody>
              {demand.length === 0 && <EmptyRow columns={6} text="No customer orders still to prepare for this date." />}
              {sortedDemand.map((d) => (
                <TableRow key={d.productId}>
                  <TableCell className="whitespace-normal"><span className="font-medium">{d.name}</span><p className="text-xs text-muted-foreground">{d.code}, {d.orders} {d.orders === 1 ? "order" : "orders"}</p></TableCell>
                  <TableCell className="text-right">{d.ordered}</TableCell>
                  <TableCell className="text-right">{d.inStock}</TableCell>
                  <TableCell className="text-right">{d.toMake}</TableCell>
                  <TableCell className="text-right">{d.shortfall > 0 ? d.shortfall : "-"}</TableCell>
                  <TableCell><StatusBadge status={d.shortfall > 0 ? "Not covered" : "Covered"} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Section>

      <Section title="Estimated ingredient needs" description="Calculated from the recipes for every planned and in-progress batch on this date, compared with usable (not expired) stock.">
        <div className="flex flex-col gap-4">
          {short.length > 0 && (
            <Alert variant="destructive">
              <AlertTitle>Insufficient stock for this plan</AlertTitle>
              <AlertDescription>{short.map((r) => `${r.name}: short by ${qty(r.shortfall)} ${r.unit}`).join("; ")}. Batches cannot be started or finalised until the ingredients are available.</AlertDescription>
            </Alert>
          )}
          <Table>
            <TableHeader>
              <TableRow><SortHead table={needsTable} column="ingredient" label="Ingredient" /><SortHead table={needsTable} column="required" label="Required" align="right" first="desc" /><SortHead table={needsTable} column="available" label="Available" align="right" first="desc" /><SortHead table={needsTable} column="shortfall" label="Shortfall" align="right" first="desc" /><TableHead>Stock check</TableHead></TableRow>
            </TableHeader>
            <TableBody>
              {requirements.length === 0 && <EmptyRow columns={5} text="No open batches on this date." />}
              {sortedNeeds.map((r) => (
                <TableRow key={r.ingredientId}>
                  <TableCell className="font-medium">{r.name}</TableCell>
                  <TableCell className="text-right">{qty(r.required)} {r.unit}</TableCell>
                  <TableCell className="text-right">{qty(r.available)} {r.unit}</TableCell>
                  <TableCell className="text-right">{r.shortfall > 0 ? `${qty(r.shortfall)} ${r.unit}` : "-"}</TableCell>
                  <TableCell><StatusBadge status={r.shortfall > 0 ? "Insufficient" : "Sufficient"} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Section>
    </>
  );
}

async function Batches({ sp }: { sp: Params }) {
  const statuses: BatchStatus[] = ["PLANNED", "IN_PROGRESS", "COMPLETED", "CANCELLED"];
  const page = Math.max(1, Number(sp.page) || 1);
  const where = {
    ...(statuses.includes(sp.status as BatchStatus) ? { status: sp.status as BatchStatus } : {}),
    ...(sp.q ? { OR: [{ reference: { contains: sp.q } }, { product: { name: { contains: sp.q } } }] } : {}),
    ...(sp.from || sp.to ? { productionDate: { ...(sp.from ? { gte: new Date(sp.from) } : {}), ...(sp.to ? { lte: new Date(sp.to) } : {}) } } : {}),
  };
  const t = { base: "/production", params: sp, sort: readSort(sp, BATCH_KEYS, { key: "batch", dir: "desc" }) };
  const [batches, total] = await Promise.all([
    prisma.productionBatch.findMany({ where, include: { product: true, staff: true }, orderBy: [BATCH_SORT[t.sort.key](t.sort.dir), { id: "desc" }], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    prisma.productionBatch.count({ where }),
  ]);
  return (
    <Section title="Production batches">
      <div className="flex flex-col gap-4">
        <FilterBar clearHref="/production?tab=batches" hidden={{ tab: "batches" }}>
          <FilterField label="Search batch or product"><Input name="q" defaultValue={sp.q} className="w-64" /></FilterField>
          <FilterField label="Status">
            <Choice name="status" defaultValue={sp.status ?? ""} className="w-44" emptyLabel="All statuses" options={statuses.map((s) => ({ value: s, label: STATUS_LABELS[s] }))} />
          </FilterField>
          <FilterField label="From"><DatePicker name="from" defaultValue={sp.from} clearable placeholder="Any date" className="w-40" /></FilterField>
          <FilterField label="To"><DatePicker name="to" defaultValue={sp.to} clearable placeholder="Any date" className="w-40" /></FilterField>
        </FilterBar>
        <BatchTable table={t} batches={batches} empty="No batches match these filters." />
        <Pager base="/production" params={sp} page={page} total={total} />
      </div>
    </Section>
  );
}

async function Recipes({ sp, canManage }: { sp: Params; canManage: boolean }) {
  const t = { base: "/production", params: sp, sort: readSort(sp, ["product", "recipe", "yield", "versions"], { key: "product", dir: "asc" }) };
  const [recipes, products, ingredients] = await Promise.all([
    prisma.recipe.findMany({ where: { isActive: true }, include: { product: { include: { _count: { select: { recipes: true } } } }, ingredients: { include: { ingredient: true } } }, orderBy: { product: { name: "asc" } } }),
    prisma.product.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    prisma.ingredient.findMany({ orderBy: { name: "asc" } }),
  ]);
  const ingredientOptions = ingredients.map((i) => ({ value: String(i.id), label: `${i.name} (${i.unit})` }));
  const fields = (r?: (typeof recipes)[number]) => (
    <>
      <FormField name="productId" label="Product">
        <Choice id="productId" name="productId" defaultValue={r?.productId ?? ""} className="w-full" placeholder="Choose a product" options={[...products.map((p) => ({ value: p.id, label: `${p.code} ${p.name}` }))]} />
      </FormField>
      <FormField name="name" label="Recipe name"><Input id="name" name="name" defaultValue={r?.name} /></FormField>
      <FormField name="standardYield" label="Standard yield (units)" hint="The number of units this recipe makes."><Input id="standardYield" name="standardYield" type="number" min="1" step="1" defaultValue={r?.standardYield} /></FormField>
      <div className="flex flex-col gap-1.5">
        <p className="text-sm font-medium">Ingredients for the standard yield</p>
        <LineItems
          addLabel="Add ingredient"
          initial={r?.ingredients.map((i) => ({ ingredientId: String(i.ingredientId), quantity: qty(i.quantity) }))}
          columns={[
            { key: "ingredientId", label: "Ingredient", type: "select", options: ingredientOptions },
            { key: "quantity", label: "Quantity", type: "number", step: "0.001" },
          ]}
        />
      </div>
    </>
  );
  return (
    <Section
      title="Recipes"
      description="One active recipe per product. Saving a change creates a new version and keeps the earlier one as history."
      action={canManage && <FormSheet trigger="New recipe" title="New recipe" description="If the product already has a recipe, this one replaces it as the active recipe." action={saveRecipe} submitLabel="Save recipe">{fields()}</FormSheet>}
    >
      <Table>
        <TableHeader>
          <TableRow><SortHead table={t} column="product" label="Product" /><SortHead table={t} column="recipe" label="Recipe" /><SortHead table={t} column="yield" label="Standard yield" align="right" first="desc" /><TableHead>Ingredients</TableHead><SortHead table={t} column="versions" label="Versions" align="right" first="desc" />{canManage && <TableHead />}</TableRow>
        </TableHeader>
        <TableBody>
          {recipes.length === 0 && <EmptyRow columns={6} text="No recipes have been added yet." />}
          {sortRows(recipes, t.sort, { product: (r) => r.product.name, recipe: (r) => r.name, yield: (r) => r.standardYield, versions: (r) => r.product._count.recipes }).map((r) => (
            <TableRow key={r.id}>
              <TableCell className="font-medium whitespace-normal">{r.product.name}</TableCell>
              <TableCell className="whitespace-normal">{r.name}</TableCell>
              <TableCell className="text-right">{r.standardYield} units</TableCell>
              <TableCell className="whitespace-normal">{r.ingredients.map((i) => `${i.ingredient.name} ${qty(i.quantity)} ${i.ingredient.unit}`).join(", ")}</TableCell>
              <TableCell className="text-right">{r.product._count.recipes}</TableCell>
              {canManage && (
                <TableCell className="text-right">
                  <FormSheet trigger="Change" title={`Change recipe: ${r.product.name}`} description="Saved as a new version. Batches already planned keep the version they were planned with." action={saveRecipe} submitLabel="Save new version" variant="outline" size="sm">{fields(r)}</FormSheet>
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Section>
  );
}
