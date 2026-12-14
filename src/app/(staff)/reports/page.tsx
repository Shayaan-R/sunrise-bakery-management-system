import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { addDays, fmtDate, fmtDateTime, isoDate, money, parseDate, qty, today } from "@/lib/utils";
import { ReportService, type ReportFilter } from "@/services/ReportService";
import { Choice, EmptyRow, FilterBar, FilterField, PageHeader, Section, SortHead, StatusBadge, TabLinks, DatePicker, type SortTable } from "@/components/layout";
import { readSort, sortRows, type Sort } from "@/lib/sort";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";

// Which filters each report uses. "status" holds the options of its status filter.
const REPORTS: Record<string, { label: string; dates: boolean; category: boolean; status?: { label: string; options: [string, string][] } }> = {
  daily: { label: "Daily Sales", dates: true, category: true },
  monthly: { label: "Monthly Sales", dates: true, category: true },
  best: { label: "Best Sellers", dates: true, category: true },
  pending: { label: "Pending Orders", dates: false, category: true, status: { label: "Order status", options: [["RECEIVED", "Received"], ["CONFIRMED", "Confirmed"], ["IN_PREPARATION", "In Preparation"], ["READY_FOR_COLLECTION", "Ready for Collection"]] } },
  stock: { label: "Stock Levels", dates: false, category: false, status: { label: "Stock status", options: [["LOW", "Low stock"], ["OK", "Above reorder level"]] } },
  expiry: { label: "Near Expiry", dates: false, category: false, status: { label: "Expiry status", options: [["EXPIRED", "Expired"], ["NEAR", "Near expiry"]] } },
  production: { label: "Production", dates: true, category: true, status: { label: "Batch status", options: [["PLANNED", "Planned"], ["IN_PROGRESS", "In Progress"], ["COMPLETED", "Completed"], ["CANCELLED", "Cancelled"]] } },
  wastage: { label: "Wastage", dates: true, category: true },
  deliveries: { label: "Supplier Deliveries", dates: true, category: false },
};

type Params = Record<string, string | undefined>;
/** The sortable-table settings for one report table: the columns it allows and its usual order. */
const table = (sp: Params, keys: string[], fallback: Sort): SortTable => ({ base: "/reports", params: sp, sort: readSort(sp, keys, fallback) });

// Order statuses sort in the order an order moves through them, not alphabetically.
const STATUS_ORDER = ["RECEIVED", "CONFIRMED", "IN_PREPARATION", "READY_FOR_COLLECTION"];

const validDate = (text: string | undefined, fallback: string) => (text && /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : fallback);

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireUser("reports.view");
  const sp = await searchParams;
  const tab = sp.tab && REPORTS[sp.tab] ? sp.tab : "daily";
  const report = REPORTS[tab];
  const to = validDate(sp.to, isoDate(today()));
  const from = validDate(sp.from, isoDate(addDays(today(), tab === "monthly" ? -180 : -29)));
  const filter: ReportFilter = { from: from <= to ? from : to, to, categoryId: Number(sp.category) || undefined, status: sp.status || undefined };
  const [categories, suppliers] = await Promise.all([prisma.productCategory.findMany({ orderBy: { name: "asc" } }), prisma.supplier.findMany({ orderBy: { name: "asc" } })]);
  const statusFilter = tab === "deliveries" ? { label: "Supplier", options: suppliers.map((s) => [String(s.id), s.name] as [string, string]) } : report.status;

  return (
    <>
      <PageHeader title="Reports" description="Sales, orders, stock, production, wastage and supplier deliveries. Filter by date, product category and status." />
      <TabLinks base="/reports" current={tab} tabs={Object.entries(REPORTS).map(([value, r]) => ({ value, label: r.label }))} />
      <Section title={report.label} description={report.dates ? `${fmtDate(parseDate(filter.from))} to ${fmtDate(parseDate(filter.to))}` : "Current position"}>
        <div className="flex flex-col gap-4">
          <FilterBar clearHref={`/reports?tab=${tab}`} hidden={{ tab }}>
            {report.dates && <FilterField label="From"><DatePicker name="from" defaultValue={filter.from} clearable placeholder="Any date" className="w-40" /></FilterField>}
            {report.dates && <FilterField label="To"><DatePicker name="to" defaultValue={filter.to} clearable placeholder="Any date" className="w-40" /></FilterField>}
            {report.category && (
              <FilterField label="Product category">
                <Choice name="category" defaultValue={sp.category ?? ""} className="w-44" emptyLabel="All categories" options={categories.map((c) => ({ value: c.id, label: c.name }))} />
              </FilterField>
            )}
            {statusFilter && (
              <FilterField label={statusFilter.label}>
                <Choice name="status" defaultValue={sp.status ?? ""} className="w-44" emptyLabel="All" options={statusFilter.options.map(([value, label]) => ({ value, label }))} />
              </FilterField>
            )}
          </FilterBar>
          {(tab === "daily" || tab === "monthly") && <Sales sp={sp} filter={filter} period={tab === "daily" ? "day" : "month"} />}
          {tab === "best" && <BestSellers sp={sp} filter={filter} />}
          {tab === "pending" && <PendingOrders sp={sp} filter={filter} />}
          {tab === "stock" && <StockLevels sp={sp} filter={filter} />}
          {tab === "expiry" && <NearExpiry sp={sp} filter={filter} />}
          {tab === "production" && <Production sp={sp} filter={filter} />}
          {tab === "wastage" && <Wastage sp={sp} filter={filter} />}
          {tab === "deliveries" && <Deliveries sp={sp} filter={filter} />}
        </div>
      </Section>
    </>
  );
}

async function Sales({ sp, filter, period }: { sp: Params; filter: ReportFilter; period: "day" | "month" }) {
  const t = table(sp, ["period", "units", "counter", "orders", "total"], { key: "period", dir: "desc" });
  const rows = sortRows(await ReportService.sales(filter, period), t.sort, { period: (r) => r.period, units: (r) => r.units, counter: (r) => r.counter, orders: (r) => r.orders, total: (r) => r.total });
  const sum = (key: "units" | "counter" | "orders" | "total") => rows.reduce((s, r) => s + r[key], 0);
  const label = (p: string) => (period === "day" ? fmtDate(parseDate(p)) : parseDate(`${p}-01`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }));
  return (
    <Table>
      <TableHeader>
        <TableRow><SortHead table={t} column="period" label={period === "day" ? "Date" : "Month"} first="desc" /><SortHead table={t} column="units" label="Units sold" align="right" first="desc" /><SortHead table={t} column="counter" label="Counter sales" align="right" first="desc" /><SortHead table={t} column="orders" label="Collected orders" align="right" first="desc" /><SortHead table={t} column="total" label="Total sales" align="right" first="desc" /></TableRow>
      </TableHeader>
      <TableBody>
        {rows.length === 0 && <EmptyRow columns={5} text="No sales in this period." />}
        {rows.map((r) => (
          <TableRow key={r.period}>
            <TableCell className="font-medium">{label(r.period)}</TableCell><TableCell className="text-right">{r.units}</TableCell>
            <TableCell className="text-right">{money(r.counter)}</TableCell><TableCell className="text-right">{money(r.orders)}</TableCell><TableCell className="text-right">{money(r.total)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
      {rows.length > 0 && (
        <TableFooter>
          <TableRow><TableCell>Total</TableCell><TableCell className="text-right">{sum("units")}</TableCell><TableCell className="text-right">{money(sum("counter"))}</TableCell><TableCell className="text-right">{money(sum("orders"))}</TableCell><TableCell className="text-right">{money(sum("total"))}</TableCell></TableRow>
        </TableFooter>
      )}
    </Table>
  );
}

async function BestSellers({ sp, filter }: { sp: Params; filter: ReportFilter }) {
  const t = table(sp, ["rank", "code", "product", "category", "units", "revenue"], { key: "rank", dir: "asc" });
  // The rank is fixed by units sold, whichever column the table is sorted by.
  const ranked = (await ReportService.bestSellers(filter)).map((r, i) => ({ ...r, rank: i + 1 }));
  const rows = sortRows(ranked, t.sort, { rank: (r) => r.rank, code: (r) => r.code, product: (r) => r.name, category: (r) => r.category, units: (r) => r.units, revenue: (r) => r.revenue });
  return (
    <Table>
      <TableHeader><TableRow><SortHead table={t} column="rank" label="Rank" className="w-16" /><SortHead table={t} column="code" label="Code" /><SortHead table={t} column="product" label="Product" /><SortHead table={t} column="category" label="Category" /><SortHead table={t} column="units" label="Units sold" align="right" first="desc" /><SortHead table={t} column="revenue" label="Sales value" align="right" first="desc" /></TableRow></TableHeader>
      <TableBody>
        {rows.length === 0 && <EmptyRow columns={6} text="No sales in this period." />}
        {rows.map((r) => (
          <TableRow key={r.code}>
            <TableCell>{r.rank}</TableCell><TableCell>{r.code}</TableCell><TableCell className="font-medium">{r.name}</TableCell><TableCell>{r.category}</TableCell>
            <TableCell className="text-right">{r.units}</TableCell><TableCell className="text-right">{money(r.revenue)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

async function PendingOrders({ sp, filter }: { sp: Params; filter: ReportFilter }) {
  const t = table(sp, ["reference", "customer", "collection", "type", "total", "status"], { key: "collection", dir: "asc" });
  const rows = sortRows(await ReportService.pendingOrders(filter), t.sort, {
    reference: (o) => o.reference, customer: (o) => o.customer.name, collection: (o) => o.collectionAt, type: (o) => o.isSpecial, total: (o) => o.totalCost, status: (o) => STATUS_ORDER.indexOf(o.status),
  });
  return (
    <Table>
      <TableHeader><TableRow><SortHead table={t} column="reference" label="Reference" /><SortHead table={t} column="customer" label="Customer" /><SortHead table={t} column="collection" label="Collection" /><TableHead>Items</TableHead><SortHead table={t} column="type" label="Type" /><SortHead table={t} column="total" label="Total cost" align="right" first="desc" /><SortHead table={t} column="status" label="Status" /></TableRow></TableHeader>
      <TableBody>
        {rows.length === 0 && <EmptyRow columns={7} text="No pending orders match these filters." />}
        {rows.map((o) => (
          <TableRow key={o.id}>
            <TableCell className="font-medium">{o.reference}</TableCell><TableCell>{o.customer.name}</TableCell><TableCell>{fmtDateTime(o.collectionAt)}</TableCell>
            <TableCell className="whitespace-normal">{o.items.map((i) => `${i.quantity} x ${i.product.name}`).join(", ")}</TableCell>
            <TableCell>{o.isSpecial ? "Special" : "Standard"}</TableCell><TableCell className="text-right">{money(o.totalCost)}</TableCell><TableCell><StatusBadge status={o.status} /></TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

async function StockLevels({ sp, filter }: { sp: Params; filter: ReportFilter }) {
  const t = table(sp, ["code", "ingredient", "qty", "reorder", "supplier", "status"], { key: "ingredient", dir: "asc" });
  const rows = sortRows(await ReportService.stockLevels(filter), t.sort, {
    code: (i) => i.code, ingredient: (i) => i.name, qty: (i) => i.currentQty, reorder: (i) => i.reorderLevel, supplier: (i) => i.supplier?.name, status: (i) => i.low,
  });
  return (
    <Table>
      <TableHeader><TableRow><SortHead table={t} column="code" label="Code" /><SortHead table={t} column="ingredient" label="Ingredient" /><SortHead table={t} column="qty" label="Current quantity" align="right" first="desc" /><SortHead table={t} column="reorder" label="Reorder level" align="right" first="desc" /><SortHead table={t} column="supplier" label="Supplier" /><SortHead table={t} column="status" label="Stock status" first="desc" /></TableRow></TableHeader>
      <TableBody>
        {rows.length === 0 && <EmptyRow columns={6} text="No ingredients match these filters." />}
        {rows.map((i) => (
          <TableRow key={i.id}>
            <TableCell>{i.code}</TableCell><TableCell className="font-medium">{i.name}</TableCell><TableCell className="text-right">{qty(i.currentQty)} {i.unit}</TableCell>
            <TableCell className="text-right">{qty(i.reorderLevel)} {i.unit}</TableCell><TableCell>{i.supplier?.name ?? "-"}</TableCell><TableCell><StatusBadge status={i.low ? "LOW" : "In stock"} /></TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

async function NearExpiry({ sp, filter }: { sp: Params; filter: ReportFilter }) {
  const t = table(sp, ["ingredient", "batch", "remaining", "expiry"], { key: "expiry", dir: "asc" });
  const result = await ReportService.nearExpiry(filter);
  const { nearExpiryDays } = result;
  const rows = sortRows(result.rows, t.sort, { ingredient: (b) => b.ingredient.name, batch: (b) => b.batchNumber, remaining: (b) => b.quantityRemaining, expiry: (b) => b.expiryDate });
  return (
    <>
      <p className="text-sm text-muted-foreground">Batches with stock left that have expired or expire within {nearExpiryDays} day(s).</p>
      <Table>
        <TableHeader><TableRow><SortHead table={t} column="ingredient" label="Ingredient" /><SortHead table={t} column="batch" label="Batch number" /><SortHead table={t} column="remaining" label="Remaining" align="right" first="desc" /><SortHead table={t} column="expiry" label="Expiry date" /><TableHead>Expiry status</TableHead></TableRow></TableHeader>
        <TableBody>
          {rows.length === 0 && <EmptyRow columns={5} text="No batches are expired or near expiry." />}
          {rows.map((b) => (
            <TableRow key={b.id}>
              <TableCell className="font-medium">{b.ingredient.name}</TableCell><TableCell>{b.batchNumber}</TableCell><TableCell className="text-right">{qty(b.quantityRemaining)} {b.ingredient.unit}</TableCell>
              <TableCell>{fmtDate(b.expiryDate)}</TableCell><TableCell><StatusBadge status={b.state} /></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </>
  );
}

async function Production({ sp, filter }: { sp: Params; filter: ReportFilter }) {
  const t = table(sp, ["date", "product", "planned", "actual", "difference", "waste", "staff", "status"], { key: "date", dir: "desc" });
  const rows = sortRows(await ReportService.production(filter), t.sort, {
    date: (b) => b.productionDate, product: (b) => b.product.name, planned: (b) => b.plannedQty,
    actual: (b) => b.actualQty, difference: (b) => (b.actualQty === null ? null : b.actualQty - b.plannedQty), waste: (b) => (b.status === "COMPLETED" ? b.wasteQty : null), staff: (b) => b.staff.fullName, status: (b) => b.status,
  });
  const done = rows.filter((b) => b.status === "COMPLETED");
  const sum = (pick: (b: (typeof rows)[number]) => number) => done.reduce((s, b) => s + pick(b), 0);
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <SortHead table={t} column="date" label="Batch and date" first="desc" /><SortHead table={t} column="product" label="Product and category" /><SortHead table={t} column="planned" label="Planned" align="right" first="desc" /><SortHead table={t} column="actual" label="Actual" align="right" first="desc" />
          <SortHead table={t} column="difference" label="Difference" align="right" /><SortHead table={t} column="waste" label="Waste" align="right" first="desc" /><SortHead table={t} column="staff" label="Staff" /><SortHead table={t} column="status" label="Status" />
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.length === 0 && <EmptyRow columns={8} text="No production batches match these filters." />}
        {rows.map((b) => (
          <TableRow key={b.id}>
            <TableCell><span className="font-medium">{b.reference}</span><p className="text-xs text-muted-foreground">{fmtDate(b.productionDate)}</p></TableCell>
            <TableCell className="min-w-36 whitespace-normal">{b.product.name}<p className="text-xs text-muted-foreground">{b.product.category.name}</p></TableCell>
            <TableCell className="text-right">{b.plannedQty}</TableCell><TableCell className="text-right">{b.actualQty ?? "-"}</TableCell>
            <TableCell className="text-right">{b.actualQty === null ? "-" : b.actualQty - b.plannedQty}</TableCell><TableCell className="text-right">{b.status === "COMPLETED" ? b.wasteQty : "-"}</TableCell>
            <TableCell>{b.staff.fullName}</TableCell><TableCell><StatusBadge status={b.status} /></TableCell>
          </TableRow>
        ))}
      </TableBody>
      {done.length > 0 && (
        <TableFooter>
          <TableRow>
            <TableCell colSpan={2}>Completed batches: {done.length}</TableCell><TableCell className="text-right">{sum((b) => b.plannedQty)}</TableCell><TableCell className="text-right">{sum((b) => b.actualQty ?? 0)}</TableCell>
            <TableCell className="text-right">{sum((b) => (b.actualQty ?? 0) - b.plannedQty)}</TableCell><TableCell className="text-right">{sum((b) => b.wasteQty)}</TableCell><TableCell colSpan={2} />
          </TableRow>
        </TableFooter>
      )}
    </Table>
  );
}

async function Wastage({ sp, filter }: { sp: Params; filter: ReportFilter }) {
  const data = await ReportService.wastage(filter);
  const pt = table(sp, ["code", "product", "category", "batches", "planned", "actual", "wasted", "rate"], { key: "wasted", dir: "desc" });
  const wt = table(sp, ["wo-date", "wo-product", "wo-qty", "wo-by"], { key: "wo-date", dir: "desc" });
  const it = table(sp, ["iw-date", "iw-ingredient", "iw-qty", "iw-by"], { key: "iw-date", dir: "desc" });
  const rate = (p: { actual: number; waste: number }) => (p.actual + p.waste > 0 ? p.waste / (p.actual + p.waste) : null);
  const products = sortRows(data.products, pt.sort, {
    code: (p) => p.code, product: (p) => p.name, category: (p) => p.category, batches: (p) => p.batches, planned: (p) => p.planned, actual: (p) => p.actual, wasted: (p) => p.waste, rate,
  });
  const productWriteOffs = sortRows(data.productWriteOffs, wt.sort, { "wo-date": (m) => m.createdAt, "wo-product": (m) => m.product?.name, "wo-qty": (m) => Math.abs(Number(m.quantity)), "wo-by": (m) => m.user.fullName });
  const ingredientWaste = sortRows(data.ingredientWaste, it.sort, { "iw-date": (m) => m.createdAt, "iw-ingredient": (m) => m.ingredient?.name, "iw-qty": (m) => Math.abs(Number(m.quantity)), "iw-by": (m) => m.user.fullName });
  return (
    <>
      <p className="text-sm font-medium">Product waste recorded in completed batches</p>
      <Table>
        <TableHeader><TableRow><SortHead table={pt} column="code" label="Code" /><SortHead table={pt} column="product" label="Product" /><SortHead table={pt} column="category" label="Category" /><SortHead table={pt} column="batches" label="Batches" align="right" first="desc" /><SortHead table={pt} column="planned" label="Planned" align="right" first="desc" /><SortHead table={pt} column="actual" label="Actual" align="right" first="desc" /><SortHead table={pt} column="wasted" label="Wasted" align="right" first="desc" /><SortHead table={pt} column="rate" label="Waste rate" align="right" first="desc" /></TableRow></TableHeader>
        <TableBody>
          {products.length === 0 && <EmptyRow columns={8} text="No completed batches in this period." />}
          {products.map((p) => (
            <TableRow key={p.code}>
              <TableCell>{p.code}</TableCell><TableCell className="font-medium">{p.name}</TableCell><TableCell>{p.category}</TableCell><TableCell className="text-right">{p.batches}</TableCell>
              <TableCell className="text-right">{p.planned}</TableCell><TableCell className="text-right">{p.actual}</TableCell><TableCell className="text-right">{p.waste}</TableCell>
              <TableCell className="text-right">{p.actual + p.waste > 0 ? `${((p.waste / (p.actual + p.waste)) * 100).toFixed(1)}%` : "-"}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <p className="text-sm font-medium">Finished products written off (unsold or damaged)</p>
      <Table>
        <TableHeader><TableRow><SortHead table={wt} column="wo-date" label="Date and time" first="desc" /><SortHead table={wt} column="wo-product" label="Product" /><SortHead table={wt} column="wo-qty" label="Quantity" align="right" first="desc" /><TableHead>Reason</TableHead><SortHead table={wt} column="wo-by" label="Recorded by" /></TableRow></TableHeader>
        <TableBody>
          {productWriteOffs.length === 0 && <EmptyRow columns={5} text="No products written off in this period." />}
          {productWriteOffs.map((m) => (
            <TableRow key={m.id}>
              <TableCell>{fmtDateTime(m.createdAt)}</TableCell>
              <TableCell className="whitespace-normal"><span className="font-medium">{m.product?.name}</span><p className="text-xs text-muted-foreground">{m.product?.code}, {m.product?.category.name}</p></TableCell>
              <TableCell className="text-right">{Math.abs(Number(m.quantity))}</TableCell>
              <TableCell className="whitespace-normal">{m.reason}</TableCell><TableCell>{m.user.fullName}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <p className="text-sm font-medium">Ingredient stock written off as waste</p>
      <Table>
        <TableHeader><TableRow><SortHead table={it} column="iw-date" label="Date and time" first="desc" /><SortHead table={it} column="iw-ingredient" label="Ingredient" /><SortHead table={it} column="iw-qty" label="Quantity" align="right" first="desc" /><TableHead>Reason</TableHead><SortHead table={it} column="iw-by" label="Recorded by" /></TableRow></TableHeader>
        <TableBody>
          {ingredientWaste.length === 0 && <EmptyRow columns={5} text="No ingredient waste recorded in this period." />}
          {ingredientWaste.map((m) => (
            <TableRow key={m.id}>
              <TableCell>{fmtDateTime(m.createdAt)}</TableCell><TableCell className="font-medium">{m.ingredient?.name}</TableCell><TableCell className="text-right">{qty(Math.abs(Number(m.quantity)))} {m.ingredient?.unit}</TableCell>
              <TableCell className="whitespace-normal">{m.reason}</TableCell><TableCell>{m.user.fullName}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </>
  );
}

async function Deliveries({ sp, filter }: { sp: Params; filter: ReportFilter }) {
  const t = table(sp, ["reference", "date", "supplier", "by"], { key: "date", dir: "desc" });
  const rows = sortRows(await ReportService.deliveries(filter), t.sort, { reference: (d) => d.reference, date: (d) => d.deliveryDate, supplier: (d) => d.supplier.name, by: (d) => d.receivedBy.fullName });
  return (
    <Table>
      <TableHeader><TableRow><SortHead table={t} column="reference" label="Reference" /><SortHead table={t} column="date" label="Delivery date" first="desc" /><SortHead table={t} column="supplier" label="Supplier" /><TableHead>Ingredients received</TableHead><SortHead table={t} column="by" label="Received by" /></TableRow></TableHeader>
      <TableBody>
        {rows.length === 0 && <EmptyRow columns={5} text="No deliveries match these filters." />}
        {rows.map((d) => (
          <TableRow key={d.id}>
            <TableCell className="font-medium">{d.reference}</TableCell><TableCell>{fmtDate(d.deliveryDate)}</TableCell><TableCell>{d.supplier.name}</TableCell>
            <TableCell className="whitespace-normal">{d.batches.map((b) => `${b.ingredient.name} ${qty(b.quantityReceived)} ${b.ingredient.unit}`).join(", ")}</TableCell><TableCell>{d.receivedBy.fullName}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
