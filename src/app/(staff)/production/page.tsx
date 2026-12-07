import Link from "next/link";
import type { BatchStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireUser, can } from "@/lib/auth";
import { STATUS_LABELS, fmtDate, isoDate, parseDate, qty, today } from "@/lib/utils";
import { ProductionService } from "@/services/ProductionService";
import { planBatch, saveRecipe } from "@/app/actions";
import { FormField, FormSheet, LineItems } from "@/components/forms";
import { EmptyRow, FilterBar, FilterField, PAGE_SIZE, PageHeader, Pager, Section, StatusBadge, TabLinks } from "@/components/layout";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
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
      {tab === "plan" && <Plan sp={sp} canPlan={can(user.role, "production.plan")} />}
      {tab === "batches" && <Batches sp={sp} />}
      {tab === "recipes" && <Recipes canManage={can(user.role, "recipes.manage")} />}
    </>
  );
}

function BatchTable({ batches, empty }: { batches: { id: number; reference: string; productionDate: Date; plannedQty: number; actualQty: number | null; wasteQty: number; status: string; product: { name: string }; staff: { fullName: string } }[]; empty: string }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Batch</TableHead><TableHead>Production date</TableHead><TableHead>Product</TableHead><TableHead className="text-right">Planned</TableHead>
          <TableHead className="text-right">Actual</TableHead><TableHead className="text-right">Waste</TableHead><TableHead>Responsible staff</TableHead><TableHead>Status</TableHead><TableHead />
        </TableRow>
      </TableHeader>
      <TableBody>
        {batches.length === 0 && <EmptyRow columns={9} text={empty} />}
        {batches.map((b) => (
          <TableRow key={b.id}>
            <TableCell className="font-medium">{b.reference}</TableCell>
            <TableCell>{fmtDate(b.productionDate)}</TableCell>
            <TableCell>{b.product.name}</TableCell>
            <TableCell className="text-right">{b.plannedQty}</TableCell>
            <TableCell className="text-right">{b.actualQty ?? "-"}</TableCell>
            <TableCell className="text-right">{b.status === "COMPLETED" ? b.wasteQty : "-"}</TableCell>
            <TableCell>{b.staff.fullName}</TableCell>
            <TableCell><StatusBadge status={b.status} /></TableCell>
            <TableCell className="text-right"><Button variant="outline" size="sm" asChild><Link href={`/production/${b.id}`}>Open</Link></Button></TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

async function Plan({ sp, canPlan }: { sp: Params; canPlan: boolean }) {
  const date = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? parseDate(sp.date) : today();
  const [batches, requirements, products, staff] = await Promise.all([
    prisma.productionBatch.findMany({ where: { productionDate: date }, include: { product: true, staff: true }, orderBy: { id: "asc" } }),
    ProductionService.requirementsForDate(date),
    prisma.product.findMany({ where: { isActive: true, recipes: { some: { isActive: true } } }, orderBy: { name: "asc" } }),
    prisma.user.findMany({ where: { isActive: true, role: { in: ["PRODUCTION", "MANAGER"] } }, orderBy: { fullName: "asc" } }),
  ]);
  const short = requirements.filter((r) => r.shortfall > 0);
  return (
    <>
      <Section
        title={`Production plan for ${fmtDate(date)}`}
        description="Products and target quantities for the day."
        action={canPlan && (
          <FormSheet trigger="Add to plan" title="Add a batch to the plan" description="Only active products with a recipe can be planned." action={planBatch} submitLabel="Add to plan">
            <FormField name="productionDate" label="Production date"><Input id="productionDate" name="productionDate" type="date" min={isoDate(today())} defaultValue={isoDate(date < today() ? today() : date)} className="w-fit" /></FormField>
            <FormField name="productId" label="Product">
              <NativeSelect id="productId" name="productId" defaultValue="" className="w-full">
                <NativeSelectOption value="">Choose a product</NativeSelectOption>
                {products.map((p) => <NativeSelectOption key={p.id} value={p.id}>{p.code} {p.name}</NativeSelectOption>)}
              </NativeSelect>
            </FormField>
            <FormField name="plannedQty" label="Target quantity (units)"><Input id="plannedQty" name="plannedQty" type="number" min="1" step="1" /></FormField>
            <FormField name="staffId" label="Responsible staff member">
              <NativeSelect id="staffId" name="staffId" defaultValue="" className="w-full">
                <NativeSelectOption value="">Choose a staff member</NativeSelectOption>
                {staff.map((u) => <NativeSelectOption key={u.id} value={u.id}>{u.fullName}</NativeSelectOption>)}
              </NativeSelect>
            </FormField>
          </FormSheet>
        )}
      >
        <div className="flex flex-col gap-4">
          <FilterBar clearHref="/production" hidden={{ tab: "plan" }}>
            <FilterField label="Production date"><Input type="date" name="date" defaultValue={isoDate(date)} /></FilterField>
          </FilterBar>
          <BatchTable batches={batches} empty="Nothing is planned for this date." />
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
              <TableRow><TableHead>Ingredient</TableHead><TableHead className="text-right">Required</TableHead><TableHead className="text-right">Available</TableHead><TableHead className="text-right">Shortfall</TableHead><TableHead>Stock check</TableHead></TableRow>
            </TableHeader>
            <TableBody>
              {requirements.length === 0 && <EmptyRow columns={5} text="No open batches on this date." />}
              {requirements.map((r) => (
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
  const [batches, total] = await Promise.all([
    prisma.productionBatch.findMany({ where, include: { product: true, staff: true }, orderBy: [{ productionDate: "desc" }, { id: "desc" }], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    prisma.productionBatch.count({ where }),
  ]);
  return (
    <Section title="Production batches">
      <div className="flex flex-col gap-4">
        <FilterBar clearHref="/production?tab=batches" hidden={{ tab: "batches" }}>
          <FilterField label="Search batch or product"><Input name="q" defaultValue={sp.q} className="w-56" /></FilterField>
          <FilterField label="Status">
            <NativeSelect name="status" defaultValue={sp.status ?? ""}>
              <NativeSelectOption value="">All statuses</NativeSelectOption>
              {statuses.map((s) => <NativeSelectOption key={s} value={s}>{STATUS_LABELS[s]}</NativeSelectOption>)}
            </NativeSelect>
          </FilterField>
          <FilterField label="From"><Input type="date" name="from" defaultValue={sp.from} /></FilterField>
          <FilterField label="To"><Input type="date" name="to" defaultValue={sp.to} /></FilterField>
        </FilterBar>
        <BatchTable batches={batches} empty="No batches match these filters." />
        <Pager base="/production" params={sp} page={page} total={total} />
      </div>
    </Section>
  );
}

async function Recipes({ canManage }: { canManage: boolean }) {
  const [recipes, products, ingredients] = await Promise.all([
    prisma.recipe.findMany({ where: { isActive: true }, include: { product: { include: { _count: { select: { recipes: true } } } }, ingredients: { include: { ingredient: true } } }, orderBy: { product: { name: "asc" } } }),
    prisma.product.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    prisma.ingredient.findMany({ orderBy: { name: "asc" } }),
  ]);
  const ingredientOptions = ingredients.map((i) => ({ value: String(i.id), label: `${i.name} (${i.unit})` }));
  const fields = (r?: (typeof recipes)[number]) => (
    <>
      <FormField name="productId" label="Product">
        <NativeSelect id="productId" name="productId" defaultValue={r?.productId ?? ""} className="w-full">
          <NativeSelectOption value="">Choose a product</NativeSelectOption>
          {products.map((p) => <NativeSelectOption key={p.id} value={p.id}>{p.code} {p.name}</NativeSelectOption>)}
        </NativeSelect>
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
          <TableRow><TableHead>Product</TableHead><TableHead>Recipe</TableHead><TableHead className="text-right">Standard yield</TableHead><TableHead>Ingredients</TableHead><TableHead className="text-right">Versions</TableHead>{canManage && <TableHead />}</TableRow>
        </TableHeader>
        <TableBody>
          {recipes.length === 0 && <EmptyRow columns={6} text="No recipes have been added yet." />}
          {recipes.map((r) => (
            <TableRow key={r.id}>
              <TableCell className="font-medium">{r.product.name}</TableCell>
              <TableCell>{r.name}</TableCell>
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
