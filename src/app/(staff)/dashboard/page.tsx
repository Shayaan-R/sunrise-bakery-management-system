import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { can, ROLE_LABELS } from "@/lib/permissions";
import { money, qty, dateTime, date, daysUntil, isoDate, todayDb } from "@/lib/format";
import { lowStockIngredients, expiringBatches } from "@/lib/alerts";
import { salesByDay, bestSellers, parseRange } from "@/lib/reports";
import { PageHeader, Stat, Section, StatusBadge, Badge, Empty, Alert } from "@/components/ui";
import { ColumnChart, RankBars } from "@/components/charts";

export default async function Dashboard() {
  const user = await requirePermission("dashboard.view");
  const r = user.role;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const in48h = new Date(Date.now() + 48 * 3600 * 1000);

  const showSales = can(r, "sales.view"), showStock = can(r, "ingredients.view"), showOrders = can(r, "orders.view"), showProd = can(r, "production.view"), showReports = can(r, "reports.view");
  const [todaySales, monthSales, pending, low, expiring, upcoming, production, trend, best] = await Promise.all([
    showSales ? prisma.sale.aggregate({ where: { saleDate: { gte: today } }, _sum: { total: true }, _count: true }) : null,
    showReports ? prisma.sale.aggregate({ where: { saleDate: { gte: monthStart } }, _sum: { total: true } }) : null,
    showOrders ? prisma.customerOrder.count({ where: { status: { in: ["RECEIVED", "CONFIRMED", "IN_PREPARATION", "READY_FOR_COLLECTION"] } } }) : 0,
    showStock ? lowStockIngredients() : [],
    showStock ? expiringBatches() : [],
    showOrders ? prisma.customerOrder.findMany({ where: { status: { notIn: ["COLLECTED", "CANCELLED"] }, collectionAt: { lte: in48h } }, include: { customer: true }, orderBy: { collectionAt: "asc" }, take: 8 }) : [],
    showProd ? prisma.productionBatch.findMany({ where: { productionDate: todayDb() }, include: { product: true }, orderBy: { batchCode: "asc" } }) : [],
    showReports ? salesByDay(parseRange({}, 14)) : [],
    showReports ? bestSellers({ from: monthStart, to: new Date() }, undefined, 6) : [],
  ]);

  return (
    <>
      <PageHeader title={`Good ${new Date().getHours() < 12 ? "morning" : new Date().getHours() < 17 ? "afternoon" : "evening"}, ${user.fullName.split(" ")[0]}`} subtitle={`${ROLE_LABELS[r]} · ${new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}`} />
      {(low.length > 0 || expiring.length > 0) && (
        <div className="mb-6 grid gap-3 md:grid-cols-2">
          {low.length > 0 && <Alert tone="red" title={`Reorder needed: ${low.length} ingredient${low.length > 1 ? "s" : ""} at or below reorder level`}>{low.map((l) => `${l.name} (${qty(l.currentQty, l.unit)})`).join(", ")} · <Link href="/ingredients?view=low" className="underline">View</Link></Alert>}
          {expiring.length > 0 && <Alert tone="amber" title={`${expiring.length} ingredient batch${expiring.length > 1 ? "es" : ""} expired or expiring within 7 days`}><Link href="/ingredients?view=expiry" className="underline">Review expiry list</Link></Alert>}
        </div>
      )}
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {todaySales && <Stat label="Today's sales" value={money(todaySales._sum.total)} hint={`${todaySales._count} transactions`} />}
        {monthSales && <Stat label="This month" value={money(monthSales._sum.total)} />}
        {showOrders && <Stat label="Open orders" value={pending} />}
        {showProd && <Stat label="Today's batches" value={`${production.filter((p) => p.status === "COMPLETED").length} / ${production.filter((p) => p.status !== "CANCELLED").length}`} hint="completed / planned" />}
        {showStock && <Stat label="Stock alerts" value={low.length + expiring.length} tone={low.length + expiring.length ? "bad" : undefined} hint={`${low.length} low · ${expiring.length} expiry`} />}
      </div>
      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <div className="space-y-6">
          {showReports && (
            <Section title="Revenue – last 14 days" actions={<Link href="/reports?tab=sales" className="link text-xs">Full report</Link>}>
              <div className="p-5"><ColumnChart ariaLabel="Revenue last 14 days" data={trend.map((d) => ({ label: new Date(d.date + "T00:00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "short" }), value: d.revenue, sub: `${d.sales} sales` }))} prefix="MVR " /></div>
            </Section>
          )}
          {showOrders && (
            <Section title="Collections due in the next 48 hours" actions={<Link href="/orders" className="link text-xs">All orders</Link>}>
              {upcoming.length === 0 ? <Empty>No collections due.</Empty> : (
                <table className="table">
                  <thead><tr><th>Order</th><th>Customer</th><th>Collection</th><th>Status</th></tr></thead>
                  <tbody>{upcoming.map((o) => <tr key={o.id}><td><Link href={`/orders/${o.id}`} className="link font-mono text-xs">{o.reference}</Link>{o.isSpecial && <> <Badge tone="violet">Special</Badge></>}</td><td>{o.customer.fullName}</td><td className={o.collectionAt < new Date() ? "text-red-600" : ""}>{dateTime(o.collectionAt)}</td><td><StatusBadge status={o.status} /></td></tr>)}</tbody>
                </table>
              )}
            </Section>
          )}
          {showProd && (
            <Section title="Today's production" actions={<Link href="/production" className="link text-xs">Open production</Link>}>
              {production.length === 0 ? <Empty>Nothing planned today.</Empty> : (
                <table className="table">
                  <thead><tr><th>Batch</th><th>Product</th><th className="text-right">Planned</th><th className="text-right">Actual</th><th>Status</th></tr></thead>
                  <tbody>{production.map((b) => <tr key={b.id}><td><Link href={`/production/${b.id}`} className="link font-mono text-xs">{b.batchCode}</Link></td><td>{b.product.name}</td><td className="text-right">{b.plannedQty}</td><td className="text-right">{b.actualQty ?? "—"}</td><td><StatusBadge status={b.status} /></td></tr>)}</tbody>
                </table>
              )}
            </Section>
          )}
        </div>
        <div className="space-y-6">
          {showReports && best.length > 0 && <Section title="Best sellers this month"><div className="p-5"><RankBars data={best.map((b) => ({ label: b.name, value: b.units, sub: money(b.revenue) }))} suffix=" sold" /></div></Section>}
          {showStock && (
            <Section title="Expiring ingredients">
              {expiring.length === 0 ? <Empty>Nothing expiring this week.</Empty> : (
                <ul className="divide-y divide-stone-100 text-sm">
                  {expiring.slice(0, 8).map((b) => { const d = daysUntil(b.expiryDate)!; return <li key={b.id} className="flex items-center justify-between px-5 py-2.5"><span><Link href={`/ingredients/${b.ingredientId}`} className="link">{b.ingredient.name}</Link><div className="text-xs text-stone-500">{qty(b.quantityRemaining, b.ingredient.unit)} · {date(b.expiryDate)}</div></span>{d < 0 ? <Badge tone="red">Expired</Badge> : <Badge tone="amber">{d}d</Badge>}</li>; })}
                </ul>
              )}
            </Section>
          )}
          {can(r, "sales.record") && <Link href="/sales" className="btn-primary w-full py-3">Open counter sale screen</Link>}
          {can(r, "production.plan") && <Link href={`/production/plan?date=${isoDate()}`} className="btn-secondary w-full py-3">Plan today&apos;s production</Link>}
        </div>
      </div>
    </>
  );
}
