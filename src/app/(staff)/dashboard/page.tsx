import Link from "next/link";
import { CircleAlert, CookingPot, ReceiptText } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/permissions";
import { money, qty, dateTime, date, daysUntil, todayDb } from "@/lib/format";
import { linkClass } from "@/lib/ui";
import { lowStockIngredients, expiringBatches } from "@/lib/alerts";
import { getSettings } from "@/lib/settings";
import { salesByDay, bestSellers, parseRange } from "@/lib/reports";
import { PageHeader } from "@/components/page-header";
import { Indicator, StatusBadge } from "@/components/status-badge";
import { StatCard } from "@/components/stat-card";
import { EmptyState } from "@/components/empty-state";
import { RevenueChart, RankChart } from "@/components/charts";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

/** Manager dashboard (case study section 6). */
export default async function Dashboard() {
  const user = await requirePermission("dashboard.view");
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const in48h = new Date(Date.now() + 48 * 3600 * 1000);

  const [todaySales, monthSales, openOrders, low, expiring, upcoming, production, trend, best, settings] = await Promise.all([
    prisma.sale.aggregate({ where: { saleDate: { gte: today } }, _sum: { total: true }, _count: true }),
    prisma.sale.aggregate({ where: { saleDate: { gte: monthStart } }, _sum: { total: true } }),
    prisma.customerOrder.count({ where: { status: { in: ["RECEIVED", "CONFIRMED", "IN_PREPARATION", "READY_FOR_COLLECTION"] } } }),
    lowStockIngredients(),
    expiringBatches(),
    prisma.customerOrder.findMany({ where: { status: { notIn: ["COLLECTED", "CANCELLED"] }, collectionAt: { lte: in48h } }, include: { customer: true }, orderBy: { collectionAt: "asc" }, take: 8 }),
    prisma.productionBatch.findMany({ where: { productionDate: todayDb() }, include: { product: true }, orderBy: { batchCode: "asc" } }),
    salesByDay(parseRange({}, 14)),
    bestSellers({ from: monthStart, to: new Date() }, undefined, 6),
    getSettings(),
  ]);
  const hour = new Date().getHours();

  return (
    <>
      <PageHeader
        title={`Good ${hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening"}, ${user.fullName.split(" ")[0]}`}
        description={`${ROLE_LABELS[user.role]}, ${new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}`}
      />
      {(low.length > 0 || expiring.length > 0) && (
        <div className="grid gap-3 md:grid-cols-2">
          {low.length > 0 && (
            <Alert variant="destructive">
              <CircleAlert />
              <AlertTitle>Reorder needed for {low.length} ingredient{low.length > 1 ? "s" : ""}</AlertTitle>
              <AlertDescription>
                <p>{low.map((l) => `${l.name} (${qty(l.currentQty, l.unit)})`).join(", ")}</p>
                <Link href="/ingredients?view=low" className="underline underline-offset-4">View low stock</Link>
              </AlertDescription>
            </Alert>
          )}
          {expiring.length > 0 && (
            <Alert className="border-amber-200 bg-amber-50 text-amber-900 *:data-[slot=alert-description]:text-amber-800">
              <CircleAlert />
              <AlertTitle>{expiring.length} ingredient batch{expiring.length > 1 ? "es" : ""} expired or expiring within {settings.nearExpiryDays} days</AlertTitle>
              <AlertDescription><Link href="/ingredients?view=expiry" className="underline underline-offset-4">Review the expiry list</Link></AlertDescription>
            </Alert>
          )}
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Today's sales" value={money(todaySales._sum.total)} hint={`${todaySales._count} sales`} />
        <StatCard label="This month" value={money(monthSales._sum.total)} />
        <StatCard label="Open orders" value={openOrders} />
        <StatCard label="Today's batches completed" value={`${production.filter((p) => p.status === "COMPLETED").length} of ${production.length}`} />
        <StatCard label="Stock warnings" value={low.length + expiring.length} tone={low.length + expiring.length ? "bad" : undefined} hint={`${low.length} low stock, ${expiring.length} expiry`} />
      </div>
      <div className="grid items-start gap-6 xl:grid-cols-[1.6fr_1fr]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Revenue, last 14 days</CardTitle>
              <CardDescription>Counter sales per day, in MVR</CardDescription>
              <CardAction><Button variant="outline" size="sm" asChild><Link href="/reports?tab=sales">Sales report</Link></Button></CardAction>
            </CardHeader>
            <CardContent>
              <RevenueChart data={trend.map((d) => ({ label: new Date(d.date + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" }), revenue: d.revenue, sales: d.sales }))} />
            </CardContent>
          </Card>
          <Card className="gap-0 pb-0">
            <CardHeader className="pb-4">
              <CardTitle>Collections due in the next 48 hours</CardTitle>
              <CardAction><Button variant="outline" size="sm" asChild><Link href="/orders">All orders</Link></Button></CardAction>
            </CardHeader>
            {upcoming.length === 0 ? <EmptyState icon={ReceiptText} title="No collections due" /> : (
              <Table>
                <TableHeader><TableRow><TableHead className="pl-6">Order</TableHead><TableHead>Customer</TableHead><TableHead>Collection</TableHead><TableHead className="pr-6">Status</TableHead></TableRow></TableHeader>
                <TableBody>
                  {upcoming.map((o) => (
                    <TableRow key={o.id}>
                      <TableCell className="pl-6"><Link href={`/orders/${o.id}`} className={linkClass}>{o.reference}</Link>{o.isSpecial && <Indicator tone="special" className="ml-2">Special</Indicator>}</TableCell>
                      <TableCell>{o.customer.fullName}</TableCell>
                      <TableCell>{dateTime(o.collectionAt)}</TableCell>
                      <TableCell className="pr-6"><StatusBadge status={o.status} /></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>
          <Card className="gap-0 pb-0">
            <CardHeader className="pb-4">
              <CardTitle>Today’s production</CardTitle>
              <CardAction><Button variant="outline" size="sm" asChild><Link href="/production">Open production</Link></Button></CardAction>
            </CardHeader>
            {production.length === 0 ? <EmptyState icon={CookingPot} title="Nothing planned today" /> : (
              <Table>
                <TableHeader><TableRow><TableHead className="pl-6">Batch</TableHead><TableHead>Product</TableHead><TableHead className="text-right">Planned</TableHead><TableHead className="text-right">Produced</TableHead><TableHead className="pr-6">Status</TableHead></TableRow></TableHeader>
                <TableBody>
                  {production.map((b) => (
                    <TableRow key={b.id}>
                      <TableCell className="pl-6"><Link href={`/production/${b.id}`} className={linkClass}>{b.batchCode}</Link></TableCell>
                      <TableCell>{b.product.name}</TableCell>
                      <TableCell className="text-right tabular-nums">{b.plannedQty}</TableCell>
                      <TableCell className="text-right tabular-nums">{b.actualQty ?? "—"}</TableCell>
                      <TableCell className="pr-6"><StatusBadge status={b.status} /></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>
        </div>
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader><CardTitle>Best sellers this month</CardTitle><CardDescription>Units sold at the counter</CardDescription></CardHeader>
            <CardContent>{best.length === 0 ? <p className="text-sm text-muted-foreground">No sales yet this month.</p> : <RankChart data={best.map((b) => ({ label: b.name, value: b.units }))} unit="sold" />}</CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Expiring ingredients</CardTitle><CardDescription>Within {settings.nearExpiryDays} days</CardDescription></CardHeader>
            <CardContent>
              {expiring.length === 0 ? <p className="text-sm text-muted-foreground">Nothing is expiring soon.</p> : (
                <ul className="flex flex-col divide-y text-sm">
                  {expiring.slice(0, 8).map((b) => {
                    const d = daysUntil(b.expiryDate)!;
                    return (
                      <li key={b.id} className="flex items-center justify-between gap-2 py-2.5">
                        <span><Link href={`/ingredients/${b.ingredientId}`} className={linkClass}>{b.ingredient.name}</Link><span className="block text-xs text-muted-foreground">{qty(b.quantityRemaining, b.ingredient.unit)}, expires {date(b.expiryDate)}</span></span>
                        {d < 0 ? <Indicator tone="bad">Expired</Indicator> : <Indicator tone="warn">{d} days</Indicator>}
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
