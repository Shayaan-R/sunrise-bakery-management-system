import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { fmtDate, fmtDateTime, money, qty } from "@/lib/utils";
import { ReportService } from "@/services/ReportService";
import { EmptyRow, PageHeader, Section, Stat, StatusBadge } from "@/components/layout";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default async function DashboardPage() {
  await requireUser("dashboard.view");
  const d = await ReportService.dashboard();
  const { lowStock, expired, nearExpiry, nearExpiryDays } = d.alerts;

  return (
    <>
      <PageHeader title="Manager Dashboard" description="Today's position at a glance. Full figures are on the Reports page.">
        <Button variant="outline" asChild><Link href="/reports">Open reports</Link></Button>
      </PageHeader>

      {lowStock.length > 0 && (
        <Alert>
          <AlertTitle>Low stock: {lowStock.length} ingredient(s) at or below reorder level</AlertTitle>
          <AlertDescription>{lowStock.map((i) => `${i.name} (${qty(i.currentQty)} ${i.unit}, reorder at ${qty(i.reorderLevel)})`).join("; ")}</AlertDescription>
        </Alert>
      )}
      {expired.length + nearExpiry.length > 0 && (
        <Alert variant={expired.length ? "destructive" : "default"}>
          <AlertTitle>Expiry: {expired.length} expired and {nearExpiry.length} near-expiry batch(es)</AlertTitle>
          <AlertDescription>{[...expired, ...nearExpiry].map((b) => `${b.ingredient.name} batch ${b.batchNumber} (${fmtDate(b.expiryDate)})`).join("; ")}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Sales today" value={money(d.salesToday)} hint={`${d.unitsToday} unit(s) sold`} />
        <Stat label="Pending customer orders" value={d.pending.length} hint="Not yet collected or cancelled" />
        <Stat label="Ingredients at or below reorder level" value={lowStock.length} />
        <Stat label={`Batches expired or expiring in ${nearExpiryDays} day(s)`} value={expired.length + nearExpiry.length} />
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-2">
        <Section title="Pending customer orders" description="Soonest collection first.">
          <Table>
            <TableHeader><TableRow><TableHead>Reference</TableHead><TableHead>Customer</TableHead><TableHead>Collection</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
            <TableBody>
              {d.pending.length === 0 && <EmptyRow columns={4} text="No pending orders." />}
              {d.pending.slice(0, 6).map((o) => (
                <TableRow key={o.id}>
                  <TableCell className="font-medium"><Link href={`/orders/${o.id}`} className="underline">{o.reference}</Link></TableCell>
                  <TableCell>{o.customer.name}</TableCell><TableCell>{fmtDateTime(o.collectionAt)}</TableCell><TableCell><StatusBadge status={o.status} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Section>

        <Section title="Production today">
          <Table>
            <TableHeader><TableRow><TableHead>Batch</TableHead><TableHead>Product</TableHead><TableHead className="text-right">Planned</TableHead><TableHead className="text-right">Actual</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
            <TableBody>
              {d.batchesToday.length === 0 && <EmptyRow columns={5} text="Nothing is planned for today." />}
              {d.batchesToday.map((b) => (
                <TableRow key={b.id}>
                  <TableCell className="font-medium"><Link href={`/production/${b.id}`} className="underline">{b.reference}</Link></TableCell>
                  <TableCell>{b.product.name}</TableCell><TableCell className="text-right">{b.plannedQty}</TableCell><TableCell className="text-right">{b.actualQty ?? "-"}</TableCell><TableCell><StatusBadge status={b.status} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Section>

        <Section title="Best-selling products" description="Last 7 days, counter sales and collected orders.">
          <Table>
            <TableHeader><TableRow><TableHead>Product</TableHead><TableHead>Category</TableHead><TableHead className="text-right">Units sold</TableHead><TableHead className="text-right">Sales value</TableHead></TableRow></TableHeader>
            <TableBody>
              {d.bestSellers.length === 0 && <EmptyRow columns={4} text="No sales in the last 7 days." />}
              {d.bestSellers.map((p) => (
                <TableRow key={p.code}><TableCell className="font-medium">{p.name}</TableCell><TableCell>{p.category}</TableCell><TableCell className="text-right">{p.units}</TableCell><TableCell className="text-right">{money(p.revenue)}</TableCell></TableRow>
              ))}
            </TableBody>
          </Table>
        </Section>

        <Section title="Ingredient stock warnings">
          <Table>
            <TableHeader><TableRow><TableHead>Ingredient</TableHead><TableHead className="text-right">Current quantity</TableHead><TableHead className="text-right">Reorder level</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
            <TableBody>
              {lowStock.length === 0 && <EmptyRow columns={4} text="All ingredients are above their reorder level." />}
              {lowStock.map((i) => (
                <TableRow key={i.id}><TableCell className="font-medium">{i.name}</TableCell><TableCell className="text-right">{qty(i.currentQty)} {i.unit}</TableCell><TableCell className="text-right">{qty(i.reorderLevel)} {i.unit}</TableCell><TableCell><StatusBadge status="LOW" /></TableCell></TableRow>
              ))}
            </TableBody>
          </Table>
        </Section>
      </div>
    </>
  );
}
