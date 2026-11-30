import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { addDays, fmtDate, fmtDateTime, isoDate, money, parseDate, qty, today } from "@/lib/utils";
import { ReportService, type ReportFilter } from "@/services/ReportService";
import { EmptyRow, FilterBar, FilterField, PageHeader, Section, StatusBadge, TabLinks } from "@/components/layout";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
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
            {report.dates && <FilterField label="From"><Input type="date" name="from" defaultValue={filter.from} /></FilterField>}
            {report.dates && <FilterField label="To"><Input type="date" name="to" defaultValue={filter.to} /></FilterField>}
            {report.category && (
              <FilterField label="Product category">
                <NativeSelect name="category" defaultValue={sp.category ?? ""}>
                  <NativeSelectOption value="">All categories</NativeSelectOption>
                  {categories.map((c) => <NativeSelectOption key={c.id} value={c.id}>{c.name}</NativeSelectOption>)}
                </NativeSelect>
              </FilterField>
            )}
            {statusFilter && (
              <FilterField label={statusFilter.label}>
                <NativeSelect name="status" defaultValue={sp.status ?? ""}>
                  <NativeSelectOption value="">All</NativeSelectOption>
                  {statusFilter.options.map(([value, label]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}
                </NativeSelect>
              </FilterField>
            )}
          </FilterBar>
          {(tab === "daily" || tab === "monthly") && <Sales filter={filter} period={tab === "daily" ? "day" : "month"} />}
          {tab === "best" && <BestSellers filter={filter} />}
          {tab === "pending" && <PendingOrders filter={filter} />}
          {tab === "stock" && <StockLevels filter={filter} />}
          {tab === "expiry" && <NearExpiry filter={filter} />}
          {tab === "production" && <Production filter={filter} />}
          {tab === "wastage" && <Wastage filter={filter} />}
          {tab === "deliveries" && <Deliveries filter={filter} />}
        </div>
      </Section>
    </>
  );
}

async function Sales({ filter, period }: { filter: ReportFilter; period: "day" | "month" }) {
  const rows = await ReportService.sales(filter, period);
  const sum = (key: "units" | "counter" | "orders" | "total") => rows.reduce((s, r) => s + r[key], 0);
  const label = (p: string) => (period === "day" ? fmtDate(parseDate(p)) : parseDate(`${p}-01`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }));
  return (
    <Table>
      <TableHeader>
        <TableRow><TableHead>{period === "day" ? "Date" : "Month"}</TableHead><TableHead className="text-right">Units sold</TableHead><TableHead className="text-right">Counter sales</TableHead><TableHead className="text-right">Collected orders</TableHead><TableHead className="text-right">Total sales</TableHead></TableRow>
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

async function BestSellers({ filter }: { filter: ReportFilter }) {
  const rows = await ReportService.bestSellers(filter);
  return (
    <Table>
      <TableHeader><TableRow><TableHead className="w-16">Rank</TableHead><TableHead>Code</TableHead><TableHead>Product</TableHead><TableHead>Category</TableHead><TableHead className="text-right">Units sold</TableHead><TableHead className="text-right">Sales value</TableHead></TableRow></TableHeader>
      <TableBody>
        {rows.length === 0 && <EmptyRow columns={6} text="No sales in this period." />}
        {rows.map((r, i) => (
          <TableRow key={r.code}>
            <TableCell>{i + 1}</TableCell><TableCell>{r.code}</TableCell><TableCell className="font-medium">{r.name}</TableCell><TableCell>{r.category}</TableCell>
            <TableCell className="text-right">{r.units}</TableCell><TableCell className="text-right">{money(r.revenue)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

async function PendingOrders({ filter }: { filter: ReportFilter }) {
  const rows = await ReportService.pendingOrders(filter);
  return (
    <Table>
      <TableHeader><TableRow><TableHead>Reference</TableHead><TableHead>Customer</TableHead><TableHead>Collection</TableHead><TableHead>Items</TableHead><TableHead>Type</TableHead><TableHead className="text-right">Total cost</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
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

async function StockLevels({ filter }: { filter: ReportFilter }) {
  const rows = await ReportService.stockLevels(filter);
  return (
    <Table>
      <TableHeader><TableRow><TableHead>Code</TableHead><TableHead>Ingredient</TableHead><TableHead className="text-right">Current quantity</TableHead><TableHead className="text-right">Reorder level</TableHead><TableHead>Supplier</TableHead><TableHead>Stock status</TableHead></TableRow></TableHeader>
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

async function NearExpiry({ filter }: { filter: ReportFilter }) {
  const { rows, nearExpiryDays } = await ReportService.nearExpiry(filter);
  return (
    <>
      <p className="text-sm text-muted-foreground">Batches with stock left that have expired or expire within {nearExpiryDays} day(s).</p>
      <Table>
        <TableHeader><TableRow><TableHead>Ingredient</TableHead><TableHead>Batch number</TableHead><TableHead className="text-right">Remaining</TableHead><TableHead>Expiry date</TableHead><TableHead>Expiry status</TableHead></TableRow></TableHeader>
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

async function Production({ filter }: { filter: ReportFilter }) {
  const rows = await ReportService.production(filter);
  const done = rows.filter((b) => b.status === "COMPLETED");
  const sum = (pick: (b: (typeof rows)[number]) => number) => done.reduce((s, b) => s + pick(b), 0);
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Batch</TableHead><TableHead>Date</TableHead><TableHead>Product</TableHead><TableHead>Category</TableHead><TableHead className="text-right">Planned</TableHead><TableHead className="text-right">Actual</TableHead>
          <TableHead className="text-right">Difference</TableHead><TableHead className="text-right">Waste</TableHead><TableHead>Staff</TableHead><TableHead>Status</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.length === 0 && <EmptyRow columns={10} text="No production batches match these filters." />}
        {rows.map((b) => (
          <TableRow key={b.id}>
            <TableCell className="font-medium">{b.reference}</TableCell><TableCell>{fmtDate(b.productionDate)}</TableCell><TableCell>{b.product.name}</TableCell><TableCell>{b.product.category.name}</TableCell>
            <TableCell className="text-right">{b.plannedQty}</TableCell><TableCell className="text-right">{b.actualQty ?? "-"}</TableCell>
            <TableCell className="text-right">{b.actualQty === null ? "-" : b.actualQty - b.plannedQty}</TableCell><TableCell className="text-right">{b.status === "COMPLETED" ? b.wasteQty : "-"}</TableCell>
            <TableCell>{b.staff.fullName}</TableCell><TableCell><StatusBadge status={b.status} /></TableCell>
          </TableRow>
        ))}
      </TableBody>
      {done.length > 0 && (
        <TableFooter>
          <TableRow>
            <TableCell colSpan={4}>Completed batches: {done.length}</TableCell><TableCell className="text-right">{sum((b) => b.plannedQty)}</TableCell><TableCell className="text-right">{sum((b) => b.actualQty ?? 0)}</TableCell>
            <TableCell className="text-right">{sum((b) => (b.actualQty ?? 0) - b.plannedQty)}</TableCell><TableCell className="text-right">{sum((b) => b.wasteQty)}</TableCell><TableCell colSpan={2} />
          </TableRow>
        </TableFooter>
      )}
    </Table>
  );
}

async function Wastage({ filter }: { filter: ReportFilter }) {
  const { products, ingredientWaste } = await ReportService.wastage(filter);
  return (
    <>
      <p className="text-sm font-medium">Product waste recorded in completed batches</p>
      <Table>
        <TableHeader><TableRow><TableHead>Code</TableHead><TableHead>Product</TableHead><TableHead>Category</TableHead><TableHead className="text-right">Batches</TableHead><TableHead className="text-right">Planned</TableHead><TableHead className="text-right">Actual</TableHead><TableHead className="text-right">Wasted</TableHead><TableHead className="text-right">Waste rate</TableHead></TableRow></TableHeader>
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
      <p className="text-sm font-medium">Ingredient stock written off as waste</p>
      <Table>
        <TableHeader><TableRow><TableHead>Date and time</TableHead><TableHead>Ingredient</TableHead><TableHead className="text-right">Quantity</TableHead><TableHead>Reason</TableHead><TableHead>Recorded by</TableHead></TableRow></TableHeader>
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

async function Deliveries({ filter }: { filter: ReportFilter }) {
  const rows = await ReportService.deliveries(filter);
  return (
    <Table>
      <TableHeader><TableRow><TableHead>Reference</TableHead><TableHead>Delivery date</TableHead><TableHead>Supplier</TableHead><TableHead>Ingredients received</TableHead><TableHead>Received by</TableHead></TableRow></TableHeader>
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
