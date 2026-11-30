import Link from "next/link";
import type { OrderStatus, ProductionStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { money, qty, date, dateTime, label, daysUntil } from "@/lib/format";
import { parseRange, salesByDay, salesByMonth, bestSellers, ordersReport, productionReport, wastageReport, deliveriesReport } from "@/lib/reports";
import { lowStockIngredients, expiringBatches } from "@/lib/alerts";
import { PageHeader, Tabs, Section, Stat, StatusBadge, Badge, Empty } from "@/components/ui";
import { ColumnChart, RankBars, PrintButton } from "@/components/charts";

const TABS = [
  ["sales", "Sales"], ["best", "Best sellers"], ["orders", "Orders"], ["stock", "Stock levels"],
  ["expiry", "Near expiry"], ["production", "Production"], ["waste", "Wastage"], ["deliveries", "Deliveries"],
] as const;
type Tab = (typeof TABS)[number][0];

type SP = { tab?: string; from?: string; to?: string; category?: string; status?: string; supplier?: string; group?: string; days?: string };

export default async function ReportsPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePermission("reports.view");
  const sp = await searchParams;
  const tab = (TABS.find((t) => t[0] === sp.tab)?.[0] ?? "sales") as Tab;
  const range = parseRange(sp, tab === "orders" ? 14 : 30);
  const categoryId = sp.category ? Number(sp.category) : undefined;
  const [categories, suppliers] = await Promise.all([prisma.productCategory.findMany({ orderBy: { name: "asc" } }), prisma.supplier.findMany({ orderBy: { name: "asc" } })]);
  const hasDates = !["stock", "expiry"].includes(tab);
  const hasCategory = ["sales", "best", "production", "waste"].includes(tab);
  const keep = (t: string) => `/reports?tab=${t}${sp.from ? `&from=${sp.from}` : ""}${sp.to ? `&to=${sp.to}` : ""}${sp.category ? `&category=${sp.category}` : ""}`;
  const exportable = ["sales", "best", "production", "deliveries", "stock"].includes(tab);
  const exportHref = `/reports/export?tab=${tab}&from=${range.fromStr}&to=${range.toStr}${sp.category ? `&category=${sp.category}` : ""}${sp.supplier ? `&supplier=${sp.supplier}` : ""}${sp.group ? `&group=${sp.group}` : ""}`;

  return (
    <>
      <PageHeader title="Reports" subtitle="Filter by date, product category and status" actions={<>{exportable && <a href={exportHref} className="btn-secondary print:hidden">Export CSV</a>}<PrintButton /></>} />
      <div className="print:hidden"><Tabs active={tab} items={TABS.map(([k, l]) => ({ key: k, label: l, href: keep(k) }))} /></div>
      <form className="card card-pad mb-6 flex flex-wrap items-end gap-3 print:hidden">
        <input type="hidden" name="tab" value={tab} />
        {hasDates && <>
          <label className="block"><span className="label">From</span><input type="date" name="from" defaultValue={range.fromStr} className="input" /></label>
          <label className="block"><span className="label">To</span><input type="date" name="to" defaultValue={range.toStr} className="input" /></label>
        </>}
        {hasCategory && (
          <label className="block"><span className="label">Category</span>
            <select name="category" defaultValue={sp.category ?? ""} className="input w-44"><option value="">All categories</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          </label>
        )}
        {tab === "sales" && (
          <label className="block"><span className="label">Group by</span>
            <select name="group" defaultValue={sp.group ?? "day"} className="input w-32"><option value="day">Day</option><option value="month">Month</option></select>
          </label>
        )}
        {tab === "orders" && (
          <label className="block"><span className="label">Status</span>
            <select name="status" defaultValue={sp.status ?? "PENDING"} className="input w-52"><option value="PENDING">All pending</option><option value="">All statuses</option>{["RECEIVED", "CONFIRMED", "IN_PREPARATION", "READY_FOR_COLLECTION", "COLLECTED", "CANCELLED"].map((s) => <option key={s} value={s}>{label(s)}</option>)}</select>
          </label>
        )}
        {tab === "production" && (
          <label className="block"><span className="label">Status</span>
            <select name="status" defaultValue={sp.status ?? ""} className="input w-40"><option value="">All statuses</option>{["PLANNED", "IN_PROGRESS", "COMPLETED", "CANCELLED"].map((s) => <option key={s} value={s}>{label(s)}</option>)}</select>
          </label>
        )}
        {tab === "deliveries" && (
          <label className="block"><span className="label">Supplier</span>
            <select name="supplier" defaultValue={sp.supplier ?? ""} className="input w-56"><option value="">All suppliers</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
          </label>
        )}
        {tab === "expiry" && (
          <label className="block"><span className="label">Within (days)</span><input type="number" name="days" min="1" max="90" defaultValue={sp.days ?? "7"} className="input w-28" /></label>
        )}
        <button className="btn-primary">Apply filters</button>
      </form>
      <div className="mb-4 hidden text-sm print:block">Sunrise Bakery · {TABS.find((t) => t[0] === tab)?.[1]} report{hasDates ? ` · ${date(range.from)} – ${date(range.to)}` : ""} · printed {dateTime(new Date())}</div>
      {tab === "sales" && <SalesReport range={range} categoryId={categoryId} group={sp.group === "month" ? "month" : "day"} />}
      {tab === "best" && <BestReport range={range} categoryId={categoryId} />}
      {tab === "orders" && <OrdersReport range={range} status={(sp.status ?? "PENDING") as OrderStatus | "PENDING" | ""} />}
      {tab === "stock" && <StockReport />}
      {tab === "expiry" && <ExpiryReport days={Math.min(90, Math.max(1, Number(sp.days) || 7))} />}
      {tab === "production" && <ProductionReport range={range} categoryId={categoryId} status={(sp.status || undefined) as ProductionStatus | undefined} />}
      {tab === "waste" && <WasteReport range={range} categoryId={categoryId} />}
      {tab === "deliveries" && <DeliveriesReport range={range} supplierId={sp.supplier ? Number(sp.supplier) : undefined} />}
    </>
  );
}

type R = Awaited<ReturnType<typeof parseRange>>;

async function SalesReport({ range, categoryId, group }: { range: R; categoryId?: number; group: "day" | "month" }) {
  const rows = group === "month"
    ? (await salesByMonth(range, categoryId)).map((m) => ({ key: m.month, label: new Date(m.month + "-01T00:00:00").toLocaleDateString("en-GB", { month: "short", year: "numeric" }), ...m }))
    : (await salesByDay(range, categoryId)).map((d) => ({ key: d.date, label: new Date(d.date + "T00:00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "short" }), ...d }));
  const revenue = rows.reduce((s, r) => s + r.revenue, 0);
  const units = rows.reduce((s, r) => s + r.units, 0);
  const sales = rows.reduce((s, r) => s + r.sales, 0);
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-4">
        <Stat label="Revenue" value={money(revenue)} />
        <Stat label="Counter sales" value={sales.toLocaleString()} />
        <Stat label="Units sold" value={units.toLocaleString()} />
        <Stat label="Average sale" value={money(sales ? revenue / sales : 0)} />
      </div>
      <Section title={`Revenue by ${group}`}>
        <div className="p-5"><ColumnChart ariaLabel={`Revenue by ${group}`} data={rows.map((r) => ({ label: r.label, value: r.revenue, sub: `${r.sales} sales · ${r.units} units` }))} prefix="MVR " /></div>
      </Section>
      <Section title="Table">
        <table className="table">
          <thead><tr><th>{group === "month" ? "Month" : "Date"}</th><th className="text-right">Sales</th><th className="text-right">Units</th><th className="text-right">Revenue</th></tr></thead>
          <tbody>{[...rows].reverse().map((r) => <tr key={r.key}><td>{r.label}</td><td className="text-right">{r.sales}</td><td className="text-right">{r.units}</td><td className="text-right font-medium">{money(r.revenue)}</td></tr>)}</tbody>
        </table>
      </Section>
    </div>
  );
}

async function BestReport({ range, categoryId }: { range: R; categoryId?: number }) {
  const rows = await bestSellers(range, categoryId, 15);
  if (rows.length === 0) return <div className="card"><Empty>No sales in this period.</Empty></div>;
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Section title="Units sold (counter sales)"><div className="p-5"><RankBars data={rows.slice(0, 10).map((r) => ({ label: r.name, value: r.units, sub: money(r.revenue) }))} suffix=" units" /></div></Section>
      <Section title="Ranking">
        <table className="table">
          <thead><tr><th>#</th><th>Product</th><th>Category</th><th className="text-right">Units</th><th className="text-right">Revenue</th></tr></thead>
          <tbody>{rows.map((r, i) => <tr key={r.code}><td>{i + 1}</td><td>{r.name}</td><td>{r.category}</td><td className="text-right">{r.units}</td><td className="text-right">{money(r.revenue)}</td></tr>)}</tbody>
        </table>
      </Section>
    </div>
  );
}

async function OrdersReport({ range, status }: { range: R; status: OrderStatus | "PENDING" | "" }) {
  const orders = await ordersReport(range, status || undefined);
  const value = orders.reduce((s, o) => s + Number(o.totalCost), 0);
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Orders" value={orders.length} />
        <Stat label="Order value" value={money(value)} />
        <Stat label="Special orders" value={orders.filter((o) => o.isSpecial).length} />
      </div>
      <Section title="Orders by collection date">
        {orders.length === 0 ? <Empty>No orders match.</Empty> : (
          <table className="table">
            <thead><tr><th>Reference</th><th>Customer</th><th>Collection</th><th>Type</th><th className="text-right">Total</th><th>Status</th></tr></thead>
            <tbody>{orders.map((o) => <tr key={o.id}><td><Link className="link font-mono text-xs" href={`/orders/${o.id}`}>{o.reference}</Link></td><td>{o.customer.fullName}</td><td>{dateTime(o.collectionAt)}</td><td>{o.isSpecial ? <Badge tone="violet">Special</Badge> : "Standard"}</td><td className="text-right">{money(o.totalCost)}</td><td><StatusBadge status={o.status} /></td></tr>)}</tbody>
          </table>
        )}
      </Section>
    </div>
  );
}

async function StockReport() {
  const [ingredients, low, products] = await Promise.all([
    prisma.ingredient.findMany({ where: { isActive: true }, include: { supplier: true }, orderBy: { code: "asc" } }),
    lowStockIngredients(),
    prisma.product.findMany({ where: { isActive: true, trackStock: true }, include: { category: true }, orderBy: { code: "asc" } }),
  ]);
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Active ingredients" value={ingredients.length} />
        <Stat label="At / below reorder level" value={low.length} tone={low.length ? "bad" : undefined} />
        <Stat label="Products out of stock" value={products.filter((p) => p.stockQty === 0).length} tone="warn" />
      </div>
      <Section title="Ingredient stock levels">
        <table className="table">
          <thead><tr><th>Code</th><th>Ingredient</th><th className="text-right">Current</th><th className="text-right">Reorder level</th><th>Supplier</th><th>Status</th></tr></thead>
          <tbody>{ingredients.map((i) => { const lowNow = Number(i.currentQty) <= Number(i.reorderLevel); return <tr key={i.id}><td className="font-mono text-xs">{i.code}</td><td>{i.name}</td><td className="text-right">{qty(i.currentQty, i.unit)}</td><td className="text-right">{qty(i.reorderLevel, i.unit)}</td><td>{i.supplier?.name}</td><td>{lowNow ? <Badge tone="red">⚠ Reorder</Badge> : <Badge tone="green">OK</Badge>}</td></tr>; })}</tbody>
        </table>
      </Section>
      <Section title="Finished product availability">
        <table className="table">
          <thead><tr><th>Code</th><th>Product</th><th>Category</th><th className="text-right">In stock</th></tr></thead>
          <tbody>{products.map((p) => <tr key={p.id}><td className="font-mono text-xs">{p.code}</td><td>{p.name}</td><td>{p.category.name}</td><td className={`text-right ${p.stockQty === 0 ? "font-semibold text-red-600" : ""}`}>{p.stockQty}</td></tr>)}</tbody>
        </table>
      </Section>
    </div>
  );
}

async function ExpiryReport({ days }: { days: number }) {
  const batches = await expiringBatches(days);
  return (
    <Section title={`Ingredient batches expired or expiring within ${days} days`}>
      {batches.length === 0 ? <Empty>Nothing expiring in this window.</Empty> : (
        <table className="table">
          <thead><tr><th>Ingredient</th><th>Batch</th><th className="text-right">Remaining</th><th>Expiry</th><th>Status</th></tr></thead>
          <tbody>{batches.map((b) => { const d = daysUntil(b.expiryDate)!; return <tr key={b.id}><td>{b.ingredient.name}</td><td className="font-mono text-xs">{b.batchNumber}</td><td className="text-right">{qty(b.quantityRemaining, b.ingredient.unit)}</td><td>{date(b.expiryDate)}</td><td>{d < 0 ? <Badge tone="red">Expired</Badge> : <Badge tone="amber">{d} day{d === 1 ? "" : "s"} left</Badge>}</td></tr>; })}</tbody>
        </table>
      )}
    </Section>
  );
}

async function ProductionReport({ range, categoryId, status }: { range: R; categoryId?: number; status?: ProductionStatus }) {
  const { batches, summary } = await productionReport(range, categoryId, status);
  const planned = summary.reduce((s, r) => s + r.planned, 0), actual = summary.reduce((s, r) => s + r.actual, 0), waste = summary.reduce((s, r) => s + r.waste, 0);
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-4">
        <Stat label="Batches" value={batches.length} />
        <Stat label="Planned (completed)" value={planned.toLocaleString()} />
        <Stat label="Actual produced" value={actual.toLocaleString()} hint={planned ? `${((actual / planned) * 100).toFixed(1)}% of plan` : undefined} />
        <Stat label="Waste" value={waste.toLocaleString()} tone="warn" hint={actual ? `${((waste / actual) * 100).toFixed(1)}% of output` : undefined} />
      </div>
      <Section title="Planned vs actual by product (completed batches)">
        {summary.length === 0 ? <Empty>No completed production in this period.</Empty> : (
          <table className="table">
            <thead><tr><th>Product</th><th>Category</th><th className="text-right">Batches</th><th className="text-right">Planned</th><th className="text-right">Actual</th><th className="text-right">Variance</th><th className="text-right">Waste</th><th className="text-right">Waste %</th></tr></thead>
            <tbody>{summary.map((r) => <tr key={r.code}><td>{r.name}</td><td>{r.category}</td><td className="text-right">{r.batches}</td><td className="text-right">{r.planned}</td><td className="text-right">{r.actual}</td><td className={`text-right ${r.actual < r.planned ? "text-red-600" : "text-emerald-600"}`}>{r.actual - r.planned}</td><td className="text-right">{r.waste}</td><td className="text-right">{r.actual ? ((r.waste / r.actual) * 100).toFixed(1) : "0.0"}%</td></tr>)}</tbody>
          </table>
        )}
      </Section>
      <Section title="Batches">
        <table className="table">
          <thead><tr><th>Batch</th><th>Date</th><th>Product</th><th className="text-right">Planned</th><th className="text-right">Actual</th><th className="text-right">Waste</th><th>Status</th></tr></thead>
          <tbody>{batches.slice(0, 150).map((b) => <tr key={b.id}><td><Link href={`/production/${b.id}`} className="link font-mono text-xs">{b.batchCode}</Link></td><td>{date(b.productionDate)}</td><td>{b.product.name}</td><td className="text-right">{b.plannedQty}</td><td className="text-right">{b.actualQty ?? "—"}</td><td className="text-right">{b.status === "COMPLETED" ? b.wasteQty : "—"}</td><td><StatusBadge status={b.status} /></td></tr>)}</tbody>
        </table>
      </Section>
    </div>
  );
}

async function WasteReport({ range, categoryId }: { range: R; categoryId?: number }) {
  const { production, productWaste, ingredientWaste } = await wastageReport(range, categoryId);
  const prodWaste = production.reduce((s, r) => s + r.waste, 0);
  const unsold = productWaste.reduce((s, m) => s - Number(m.quantity), 0);
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Damaged in production" value={`${prodWaste} units`} tone="warn" />
        <Stat label="Finished goods written off" value={`${unsold} units`} tone="warn" />
        <Stat label="Ingredient write-offs" value={ingredientWaste.length} hint="adjustments & expired disposals" />
      </div>
      <Section title="Production waste by product">
        {production.length === 0 ? <Empty>No production waste.</Empty> : <div className="p-5"><RankBars data={production.filter((p) => p.waste > 0).map((p) => ({ label: p.name, value: p.waste, sub: `${((p.waste / Math.max(1, p.actual)) * 100).toFixed(1)}% of output` }))} suffix=" units" /></div>}
      </Section>
      <div className="grid gap-6 xl:grid-cols-2">
        <Section title="Finished goods written off">
          {productWaste.length === 0 ? <Empty>None recorded.</Empty> : (
            <table className="table"><thead><tr><th>When</th><th>Product</th><th className="text-right">Qty</th><th>Reason</th></tr></thead>
              <tbody>{productWaste.map((m) => <tr key={m.id}><td>{dateTime(m.createdAt)}</td><td>{m.product?.name}</td><td className="text-right">{-Number(m.quantity)}</td><td className="text-stone-500">{m.reason}</td></tr>)}</tbody></table>
          )}
        </Section>
        <Section title="Ingredient write-offs">
          {ingredientWaste.length === 0 ? <Empty>None recorded.</Empty> : (
            <table className="table"><thead><tr><th>When</th><th>Ingredient</th><th className="text-right">Qty</th><th>Reason</th></tr></thead>
              <tbody>{ingredientWaste.map((m) => <tr key={m.id}><td>{dateTime(m.createdAt)}</td><td>{m.ingredient?.name}</td><td className="text-right">{qty(-Number(m.quantity), m.ingredient?.unit)}</td><td className="text-stone-500">{m.reason ?? label(m.movementType)}</td></tr>)}</tbody></table>
          )}
        </Section>
      </div>
    </div>
  );
}

async function DeliveriesReport({ range, supplierId }: { range: R; supplierId?: number }) {
  const deliveries = await deliveriesReport(range, supplierId);
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Deliveries" value={deliveries.length} />
        <Stat label="Batches received" value={deliveries.reduce((s, d) => s + d.batches.length, 0)} />
        <Stat label="Suppliers" value={new Set(deliveries.map((d) => d.supplierId)).size} />
      </div>
      <Section title="Supplier deliveries">
        {deliveries.length === 0 ? <Empty>No deliveries in this period.</Empty> : (
          <table className="table">
            <thead><tr><th>Reference</th><th>Date</th><th>Supplier</th><th>Items received</th><th>Received by</th></tr></thead>
            <tbody>{deliveries.map((d) => <tr key={d.id}><td><Link href={`/deliveries/${d.id}`} className="link font-mono text-xs">{d.reference}</Link></td><td>{date(d.deliveryDate)}</td><td>{d.supplier.name}</td><td className="text-xs">{d.batches.map((b) => `${b.ingredient.name} ${qty(b.quantityReceived, b.ingredient.unit)}`).join(", ")}</td><td>{d.receivedBy.fullName}</td></tr>)}</tbody>
          </table>
        )}
      </Section>
    </div>
  );
}
