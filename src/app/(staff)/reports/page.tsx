import Link from "next/link";
import type { OrderStatus, ProductionStatus } from "@prisma/client";
import { ChartColumn } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { money, qty, date, dateTime, label, daysUntil } from "@/lib/format";
import { linkClass } from "@/lib/ui";
import { parseRange, salesByDay, salesByMonth, bestSellers, ordersReport, productionReport, wastageReport, deliveriesReport } from "@/lib/reports";
import { lowStockIngredients, expiringBatches } from "@/lib/alerts";
import { getSettings } from "@/lib/settings";
import { PageHeader } from "@/components/page-header";
import { Indicator, StatusBadge } from "@/components/status-badge";
import { StatCard } from "@/components/stat-card";
import { EmptyState } from "@/components/empty-state";
import { LinkTabs } from "@/components/link-tabs";
import { RevenueChart, RankChart } from "@/components/charts";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const TABS = [
  ["sales", "Sales"], ["best", "Best sellers"], ["orders", "Pending orders"], ["stock", "Stock levels"],
  ["expiry", "Near expiry"], ["production", "Production"], ["waste", "Wastage"], ["deliveries", "Deliveries"],
] as const;
type Tab = (typeof TABS)[number][0];
type SP = { tab?: string; from?: string; to?: string; category?: string; status?: string; group?: string };
type R = ReturnType<typeof parseRange>;

/** Manager and administrator reports, filterable by date, product category and status (case study section 6). */
export default async function ReportsPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePermission("reports.view");
  const sp = await searchParams;
  const tab = (TABS.find((t) => t[0] === sp.tab)?.[0] ?? "sales") as Tab;
  // Pending orders look forward: by default from a week ago to two weeks ahead.
  const range = tab === "orders" ? parseRange(sp, 7, 14) : parseRange(sp, 30);
  const categoryId = sp.category ? Number(sp.category) : undefined;
  const categories = await prisma.productCategory.findMany({ orderBy: { name: "asc" } });
  const hasDates = !["stock", "expiry"].includes(tab);
  const hasCategory = ["sales", "best", "production", "waste"].includes(tab);
  const keep = (t: string) => `/reports?tab=${t}${sp.from ? `&from=${sp.from}` : ""}${sp.to ? `&to=${sp.to}` : ""}${sp.category ? `&category=${sp.category}` : ""}`;

  return (
    <>
      <PageHeader title="Reports" description="Filter by date, product category and status" />
      <LinkTabs active={tab} items={TABS.map(([k, l]) => ({ key: k, label: l, href: keep(k) }))} />
      {(hasDates || hasCategory || tab === "orders" || tab === "production" || tab === "sales") && (
        <form className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="tab" value={tab} />
          {hasDates && (
            <>
              <Field className="w-40"><FieldLabel htmlFor="from">From</FieldLabel><Input id="from" type="date" name="from" defaultValue={range.fromStr} /></Field>
              <Field className="w-40"><FieldLabel htmlFor="to">To</FieldLabel><Input id="to" type="date" name="to" defaultValue={range.toStr} /></Field>
            </>
          )}
          {hasCategory && (
            <Field className="w-44">
              <FieldLabel htmlFor="category">Product category</FieldLabel>
              <NativeSelect id="category" name="category" className="w-full" defaultValue={sp.category ?? ""}>
                <NativeSelectOption value="">All categories</NativeSelectOption>
                {categories.map((c) => <NativeSelectOption key={c.id} value={c.id}>{c.name}</NativeSelectOption>)}
              </NativeSelect>
            </Field>
          )}
          {tab === "sales" && (
            <Field className="w-32">
              <FieldLabel htmlFor="group">Show by</FieldLabel>
              <NativeSelect id="group" name="group" className="w-full" defaultValue={sp.group ?? "day"}>
                <NativeSelectOption value="day">Day</NativeSelectOption>
                <NativeSelectOption value="month">Month</NativeSelectOption>
              </NativeSelect>
            </Field>
          )}
          {tab === "orders" && (
            <Field className="w-52">
              <FieldLabel htmlFor="status">Order status</FieldLabel>
              <NativeSelect id="status" name="status" className="w-full" defaultValue={sp.status ?? "PENDING"}>
                <NativeSelectOption value="PENDING">All pending</NativeSelectOption>
                <NativeSelectOption value="">All statuses</NativeSelectOption>
                {["RECEIVED", "CONFIRMED", "IN_PREPARATION", "READY_FOR_COLLECTION", "COLLECTED", "CANCELLED"].map((s) => <NativeSelectOption key={s} value={s}>{label(s)}</NativeSelectOption>)}
              </NativeSelect>
            </Field>
          )}
          {tab === "production" && (
            <Field className="w-40">
              <FieldLabel htmlFor="status">Batch status</FieldLabel>
              <NativeSelect id="status" name="status" className="w-full" defaultValue={sp.status ?? ""}>
                <NativeSelectOption value="">All statuses</NativeSelectOption>
                {["PLANNED", "IN_PROGRESS", "COMPLETED"].map((s) => <NativeSelectOption key={s} value={s}>{label(s)}</NativeSelectOption>)}
              </NativeSelect>
            </Field>
          )}
          <Button type="submit">Apply filters</Button>
        </form>
      )}
      {tab === "sales" && <SalesReport range={range} categoryId={categoryId} group={sp.group === "month" ? "month" : "day"} />}
      {tab === "best" && <BestReport range={range} categoryId={categoryId} />}
      {tab === "orders" && <OrdersReport range={range} status={(sp.status ?? "PENDING") as OrderStatus | "PENDING" | ""} />}
      {tab === "stock" && <StockReport />}
      {tab === "expiry" && <ExpiryReport />}
      {tab === "production" && <ProductionReport range={range} categoryId={categoryId} status={(sp.status || undefined) as ProductionStatus | undefined} />}
      {tab === "waste" && <WasteReport range={range} categoryId={categoryId} />}
      {tab === "deliveries" && <DeliveriesReport range={range} />}
    </>
  );
}

function TableCard({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <Card className="gap-0 pb-0">
      <CardHeader className="pb-4"><CardTitle>{title}</CardTitle>{description && <CardDescription>{description}</CardDescription>}</CardHeader>
      {children}
    </Card>
  );
}

async function SalesReport({ range, categoryId, group }: { range: R; categoryId?: number; group: "day" | "month" }) {
  const rows = group === "month"
    ? (await salesByMonth(range, categoryId)).map((m) => ({ key: m.month, label: new Date(m.month + "-01T00:00:00").toLocaleDateString("en-GB", { month: "short", year: "numeric" }), ...m }))
    : (await salesByDay(range, categoryId)).map((d) => ({ key: d.date, label: new Date(d.date + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" }), ...d }));
  const revenue = rows.reduce((s, r) => s + r.revenue, 0);
  const units = rows.reduce((s, r) => s + r.units, 0);
  const sales = rows.reduce((s, r) => s + r.sales, 0);
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-4">
        <StatCard label="Revenue" value={money(revenue)} />
        <StatCard label="Counter sales" value={sales.toLocaleString()} />
        <StatCard label="Units sold" value={units.toLocaleString()} />
        <StatCard label="Average sale" value={money(sales ? revenue / sales : 0)} />
      </div>
      <Card>
        <CardHeader><CardTitle>Revenue by {group}</CardTitle><CardDescription>Counter sales, in MVR</CardDescription></CardHeader>
        <CardContent><RevenueChart data={rows.map((r) => ({ label: r.label, revenue: r.revenue, sales: r.sales }))} /></CardContent>
      </Card>
      <TableCard title={group === "month" ? "Monthly sales" : "Daily sales"}>
        <Table>
          <TableHeader><TableRow><TableHead className="pl-6">{group === "month" ? "Month" : "Date"}</TableHead><TableHead className="text-right">Sales</TableHead><TableHead className="text-right">Units</TableHead><TableHead className="pr-6 text-right">Revenue</TableHead></TableRow></TableHeader>
          <TableBody>{[...rows].reverse().map((r) => <TableRow key={r.key}><TableCell className="pl-6">{r.label}</TableCell><TableCell className="text-right tabular-nums">{r.sales}</TableCell><TableCell className="text-right tabular-nums">{r.units}</TableCell><TableCell className="pr-6 text-right tabular-nums">{money(r.revenue)}</TableCell></TableRow>)}</TableBody>
        </Table>
      </TableCard>
    </>
  );
}

async function BestReport({ range, categoryId }: { range: R; categoryId?: number }) {
  const rows = await bestSellers(range, categoryId, 15);
  if (rows.length === 0) return <Card><EmptyState icon={ChartColumn} title="No sales in this period" /></Card>;
  return (
    <div className="grid items-start gap-6 xl:grid-cols-2">
      <Card>
        <CardHeader><CardTitle>Top 10 by units sold</CardTitle></CardHeader>
        <CardContent><RankChart data={rows.slice(0, 10).map((r) => ({ label: r.name, value: r.units }))} unit="units" /></CardContent>
      </Card>
      <TableCard title="Ranking">
        <Table>
          <TableHeader><TableRow><TableHead className="pl-6">Rank</TableHead><TableHead>Product</TableHead><TableHead>Category</TableHead><TableHead className="text-right">Units</TableHead><TableHead className="pr-6 text-right">Revenue</TableHead></TableRow></TableHeader>
          <TableBody>{rows.map((r, i) => <TableRow key={r.code}><TableCell className="pl-6 tabular-nums">{i + 1}</TableCell><TableCell>{r.name}</TableCell><TableCell>{r.category}</TableCell><TableCell className="text-right tabular-nums">{r.units}</TableCell><TableCell className="pr-6 text-right tabular-nums">{money(r.revenue)}</TableCell></TableRow>)}</TableBody>
        </Table>
      </TableCard>
    </div>
  );
}

async function OrdersReport({ range, status }: { range: R; status: OrderStatus | "PENDING" | "" }) {
  const orders = await ordersReport(range, status || undefined);
  const value = orders.reduce((s, o) => s + Number(o.totalCost), 0);
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Orders" value={orders.length} />
        <StatCard label="Order value" value={money(value)} />
        <StatCard label="Special orders" value={orders.filter((o) => o.isSpecial).length} />
      </div>
      <TableCard title="Orders by collection date">
        {orders.length === 0 ? <EmptyState icon={ChartColumn} title="No orders match these filters" /> : (
          <Table>
            <TableHeader><TableRow><TableHead className="pl-6">Reference</TableHead><TableHead>Customer</TableHead><TableHead>Collection</TableHead><TableHead>Type</TableHead><TableHead className="text-right">Total</TableHead><TableHead className="pr-6">Status</TableHead></TableRow></TableHeader>
            <TableBody>{orders.map((o) => <TableRow key={o.id}><TableCell className="pl-6"><Link className={linkClass} href={`/orders/${o.id}`}>{o.reference}</Link></TableCell><TableCell>{o.customer.fullName}</TableCell><TableCell>{dateTime(o.collectionAt)}</TableCell><TableCell>{o.isSpecial ? <Indicator tone="special">Special</Indicator> : <span className="text-muted-foreground">Standard</span>}</TableCell><TableCell className="text-right tabular-nums">{money(o.totalCost)}</TableCell><TableCell className="pr-6"><StatusBadge status={o.status} /></TableCell></TableRow>)}</TableBody>
          </Table>
        )}
      </TableCard>
    </>
  );
}

async function StockReport() {
  const [ingredients, low, products] = await Promise.all([
    prisma.ingredient.findMany({ include: { supplier: true }, orderBy: { code: "asc" } }),
    lowStockIngredients(),
    prisma.product.findMany({ where: { isActive: true, trackStock: true }, include: { category: true }, orderBy: { code: "asc" } }),
  ]);
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Ingredients" value={ingredients.length} />
        <StatCard label="At or below reorder level" value={low.length} tone={low.length ? "bad" : undefined} />
        <StatCard label="Products out of stock" value={products.filter((p) => p.stockQty === 0).length} tone="warn" />
      </div>
      <TableCard title="Ingredient stock levels">
        <Table>
          <TableHeader><TableRow><TableHead className="pl-6">Code</TableHead><TableHead>Ingredient</TableHead><TableHead className="text-right">Current</TableHead><TableHead className="text-right">Reorder level</TableHead><TableHead>Supplier</TableHead><TableHead className="pr-6">Status</TableHead></TableRow></TableHeader>
          <TableBody>{ingredients.map((i) => { const lowNow = Number(i.currentQty) <= Number(i.reorderLevel); return <TableRow key={i.id}><TableCell className="pl-6 text-muted-foreground">{i.code}</TableCell><TableCell>{i.name}</TableCell><TableCell className="text-right tabular-nums">{qty(i.currentQty, i.unit)}</TableCell><TableCell className="text-right tabular-nums">{qty(i.reorderLevel, i.unit)}</TableCell><TableCell>{i.supplier?.name}</TableCell><TableCell className="pr-6">{lowNow ? <Indicator tone="bad">Reorder</Indicator> : <Indicator tone="good">OK</Indicator>}</TableCell></TableRow>; })}</TableBody>
        </Table>
      </TableCard>
      <TableCard title="Finished product availability">
        <Table>
          <TableHeader><TableRow><TableHead className="pl-6">Code</TableHead><TableHead>Product</TableHead><TableHead>Category</TableHead><TableHead className="pr-6 text-right">In stock</TableHead></TableRow></TableHeader>
          <TableBody>{products.map((p) => <TableRow key={p.id}><TableCell className="pl-6 text-muted-foreground">{p.code}</TableCell><TableCell>{p.name}</TableCell><TableCell>{p.category.name}</TableCell><TableCell className={`pr-6 text-right tabular-nums ${p.stockQty === 0 ? "font-medium text-destructive" : ""}`}>{p.stockQty}</TableCell></TableRow>)}</TableBody>
        </Table>
      </TableCard>
    </>
  );
}

async function ExpiryReport() {
  const [batches, settings] = await Promise.all([expiringBatches(), getSettings()]);
  return (
    <TableCard title={`Batches expired or expiring within ${settings.nearExpiryDays} days`} description="The administrator sets the near-expiry period in system settings">
      {batches.length === 0 ? <EmptyState icon={ChartColumn} title="Nothing is expiring soon" /> : (
        <Table>
          <TableHeader><TableRow><TableHead className="pl-6">Ingredient</TableHead><TableHead>Batch</TableHead><TableHead className="text-right">Remaining</TableHead><TableHead>Expiry</TableHead><TableHead className="pr-6">Status</TableHead></TableRow></TableHeader>
          <TableBody>{batches.map((b) => { const d = daysUntil(b.expiryDate)!; return <TableRow key={b.id}><TableCell className="pl-6">{b.ingredient.name}</TableCell><TableCell className="text-muted-foreground">{b.batchNumber}</TableCell><TableCell className="text-right tabular-nums">{qty(b.quantityRemaining, b.ingredient.unit)}</TableCell><TableCell>{date(b.expiryDate)}</TableCell><TableCell className="pr-6">{d < 0 ? <Indicator tone="bad">Expired</Indicator> : <Indicator tone="warn">{d} day{d === 1 ? "" : "s"} left</Indicator>}</TableCell></TableRow>; })}</TableBody>
        </Table>
      )}
    </TableCard>
  );
}

async function ProductionReport({ range, categoryId, status }: { range: R; categoryId?: number; status?: ProductionStatus }) {
  const { batches, summary } = await productionReport(range, categoryId, status);
  const planned = summary.reduce((s, r) => s + r.planned, 0), actual = summary.reduce((s, r) => s + r.actual, 0), waste = summary.reduce((s, r) => s + r.waste, 0);
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-4">
        <StatCard label="Batches" value={batches.length} />
        <StatCard label="Planned (completed batches)" value={planned.toLocaleString()} />
        <StatCard label="Actually produced" value={actual.toLocaleString()} hint={planned ? `${((actual / planned) * 100).toFixed(1)}% of the plan` : undefined} />
        <StatCard label="Damaged or wasted" value={waste.toLocaleString()} tone="warn" hint={actual ? `${((waste / actual) * 100).toFixed(1)}% of output` : undefined} />
      </div>
      <TableCard title="Planned and actual output by product" description="Completed batches only">
        {summary.length === 0 ? <EmptyState icon={ChartColumn} title="No completed production in this period" /> : (
          <Table>
            <TableHeader><TableRow><TableHead className="pl-6">Product</TableHead><TableHead>Category</TableHead><TableHead className="text-right">Batches</TableHead><TableHead className="text-right">Planned</TableHead><TableHead className="text-right">Actual</TableHead><TableHead className="text-right">Difference</TableHead><TableHead className="text-right">Waste</TableHead><TableHead className="pr-6 text-right">Waste %</TableHead></TableRow></TableHeader>
            <TableBody>{summary.map((r) => <TableRow key={r.code}><TableCell className="pl-6">{r.name}</TableCell><TableCell>{r.category}</TableCell><TableCell className="text-right tabular-nums">{r.batches}</TableCell><TableCell className="text-right tabular-nums">{r.planned}</TableCell><TableCell className="text-right tabular-nums">{r.actual}</TableCell><TableCell className={`text-right tabular-nums ${r.actual < r.planned ? "text-red-600" : "text-emerald-600"}`}>{r.actual - r.planned}</TableCell><TableCell className="text-right tabular-nums">{r.waste}</TableCell><TableCell className="pr-6 text-right tabular-nums">{r.actual ? ((r.waste / r.actual) * 100).toFixed(1) : "0.0"}%</TableCell></TableRow>)}</TableBody>
          </Table>
        )}
      </TableCard>
      <TableCard title="Batches">
        <Table>
          <TableHeader><TableRow><TableHead className="pl-6">Batch</TableHead><TableHead>Date</TableHead><TableHead>Product</TableHead><TableHead className="text-right">Planned</TableHead><TableHead className="text-right">Actual</TableHead><TableHead className="text-right">Waste</TableHead><TableHead className="pr-6">Status</TableHead></TableRow></TableHeader>
          <TableBody>{batches.slice(0, 150).map((b) => <TableRow key={b.id}><TableCell className="pl-6"><Link href={`/production/${b.id}`} className={linkClass}>{b.batchCode}</Link></TableCell><TableCell>{date(b.productionDate)}</TableCell><TableCell>{b.product.name}</TableCell><TableCell className="text-right tabular-nums">{b.plannedQty}</TableCell><TableCell className="text-right tabular-nums">{b.actualQty ?? "—"}</TableCell><TableCell className="text-right tabular-nums">{b.status === "COMPLETED" ? b.wasteQty : "—"}</TableCell><TableCell className="pr-6"><StatusBadge status={b.status} /></TableCell></TableRow>)}</TableBody>
        </Table>
      </TableCard>
    </>
  );
}

async function WasteReport({ range, categoryId }: { range: R; categoryId?: number }) {
  const { production, ingredientWaste } = await wastageReport(range, categoryId);
  const prodWaste = production.reduce((s, r) => s + r.waste, 0);
  const withWaste = production.filter((p) => p.waste > 0).sort((a, b) => b.waste - a.waste);
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard label="Products damaged or wasted in production" value={`${prodWaste} units`} tone="warn" />
        <StatCard label="Ingredient stock written off" value={ingredientWaste.length} hint="Stock adjustments that removed stock" />
      </div>
      <Card>
        <CardHeader><CardTitle>Production waste by product</CardTitle></CardHeader>
        <CardContent>{withWaste.length === 0 ? <p className="text-sm text-muted-foreground">No production waste in this period.</p> : <RankChart data={withWaste.map((p) => ({ label: p.name, value: p.waste }))} unit="units" />}</CardContent>
      </Card>
      <TableCard title="Ingredient write-offs">
        {ingredientWaste.length === 0 ? <EmptyState icon={ChartColumn} title="No ingredient stock written off" /> : (
          <Table>
            <TableHeader><TableRow><TableHead className="pl-6">When</TableHead><TableHead>Ingredient</TableHead><TableHead className="text-right">Quantity</TableHead><TableHead>Reason</TableHead><TableHead className="pr-6">By</TableHead></TableRow></TableHeader>
            <TableBody>{ingredientWaste.map((m) => <TableRow key={m.id}><TableCell className="pl-6">{dateTime(m.createdAt)}</TableCell><TableCell>{m.ingredient?.name}</TableCell><TableCell className="text-right tabular-nums">{qty(-Number(m.quantity), m.ingredient?.unit)}</TableCell><TableCell className="text-muted-foreground">{m.reason ?? label(m.movementType)}</TableCell><TableCell className="pr-6">{m.user.fullName}</TableCell></TableRow>)}</TableBody>
          </Table>
        )}
      </TableCard>
    </>
  );
}

async function DeliveriesReport({ range }: { range: R }) {
  const deliveries = await deliveriesReport(range);
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Deliveries" value={deliveries.length} />
        <StatCard label="Batches received" value={deliveries.reduce((s, d) => s + d.batches.length, 0)} />
        <StatCard label="Suppliers" value={new Set(deliveries.map((d) => d.supplierId)).size} />
      </div>
      <TableCard title="Supplier deliveries">
        {deliveries.length === 0 ? <EmptyState icon={ChartColumn} title="No deliveries in this period" /> : (
          <Table>
            <TableHeader><TableRow><TableHead className="pl-6">Reference</TableHead><TableHead>Date</TableHead><TableHead>Supplier</TableHead><TableHead>Items received</TableHead><TableHead className="pr-6">Received by</TableHead></TableRow></TableHeader>
            <TableBody>{deliveries.map((d) => <TableRow key={d.id}><TableCell className="pl-6"><Link href={`/deliveries/${d.id}`} className={linkClass}>{d.reference}</Link></TableCell><TableCell>{date(d.deliveryDate)}</TableCell><TableCell>{d.supplier.name}</TableCell><TableCell className="max-w-md whitespace-normal text-xs">{d.batches.map((b) => `${b.ingredient.name} ${qty(b.quantityReceived, b.ingredient.unit)}`).join(", ")}</TableCell><TableCell className="pr-6">{d.receivedBy.fullName}</TableCell></TableRow>)}</TableBody>
          </Table>
        )}
      </TableCard>
    </>
  );
}
