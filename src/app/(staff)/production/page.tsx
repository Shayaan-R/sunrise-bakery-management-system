import Link from "next/link";
import { ChevronLeft, ChevronRight, CookingPot, Plus } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { isoDate, dbDate } from "@/lib/format";
import { linkClass } from "@/lib/ui";
import { PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { StatCard } from "@/components/stat-card";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

function shift(d: string, n: number) {
  const x = new Date(d + "T00:00:00");
  x.setDate(x.getDate() + n);
  return isoDate(x);
}

export default async function ProductionPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const user = await requirePermission("production.view");
  const sp = await searchParams;
  const day = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : isoDate();
  const batches = await prisma.productionBatch.findMany({
    where: { productionDate: dbDate(day) },
    include: { product: true, responsible: true },
    orderBy: [{ status: "asc" }, { batchCode: "asc" }],
  });
  const done = batches.filter((b) => b.status === "COMPLETED");
  const planned = batches.reduce((s, b) => s + b.plannedQty, 0);
  const actual = done.reduce((s, b) => s + (b.actualQty ?? 0), 0);
  const waste = done.reduce((s, b) => s + b.wasteQty, 0);

  return (
    <>
      <PageHeader
        title="Production"
        description={new Date(day + "T00:00:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
        actions={<>
          <Button variant="outline" size="icon" asChild><Link href={`/production?date=${shift(day, -1)}`} aria-label="Previous day"><ChevronLeft /></Link></Button>
          <form className="flex gap-2">
            <Input type="date" name="date" defaultValue={day} className="w-40" aria-label="Production date" />
            <Button type="submit" variant="outline">Show</Button>
          </form>
          <Button variant="outline" size="icon" asChild><Link href={`/production?date=${shift(day, 1)}`} aria-label="Next day"><ChevronRight /></Link></Button>
          {day !== isoDate() && <Button variant="ghost" asChild><Link href="/production">Today</Link></Button>}
          {can(user.role, "production.plan") && <Button asChild><Link href={`/production/plan?date=${day}`}><Plus data-icon="inline-start" />Plan production</Link></Button>}
        </>}
      />
      <div className="grid gap-4 sm:grid-cols-4">
        <StatCard label="Batches" value={batches.length} hint={`${done.length} completed`} />
        <StatCard label="Planned units" value={planned} />
        <StatCard label="Actually produced" value={actual} hint="Completed batches" />
        <StatCard label="Damaged or wasted" value={waste} tone={waste > 0 ? "warn" : undefined} />
      </div>
      <Card className="gap-0 py-0">
        {batches.length === 0 ? (
          <EmptyState icon={CookingPot} title="Nothing planned for this day" description={can(user.role, "production.plan") ? "Plan production to add batches." : undefined} />
        ) : (
          <Table>
            <TableHeader><TableRow><TableHead className="pl-4">Batch</TableHead><TableHead>Product</TableHead><TableHead className="text-right">Planned</TableHead><TableHead className="text-right">Actual</TableHead><TableHead className="text-right">Waste</TableHead><TableHead>Responsible</TableHead><TableHead className="pr-4">Status</TableHead></TableRow></TableHeader>
            <TableBody>
              {batches.map((b) => (
                <TableRow key={b.id}>
                  <TableCell className="pl-4"><Link href={`/production/${b.id}`} className={linkClass}>{b.batchCode}</Link></TableCell>
                  <TableCell>{b.product.name}</TableCell>
                  <TableCell className="text-right tabular-nums">{b.plannedQty}</TableCell>
                  <TableCell className="text-right tabular-nums">{b.actualQty ?? "—"}</TableCell>
                  <TableCell className="text-right tabular-nums">{b.status === "COMPLETED" ? b.wasteQty : "—"}</TableCell>
                  <TableCell>{b.responsible.fullName}</TableCell>
                  <TableCell className="pr-4"><StatusBadge status={b.status} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </>
  );
}
