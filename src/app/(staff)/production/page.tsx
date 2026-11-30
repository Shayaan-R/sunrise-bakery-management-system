import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { isoDate, dbDate } from "@/lib/format";
import { PageHeader, StatusBadge, Empty, Stat } from "@/components/ui";

function shift(d: string, n: number) {
  const x = new Date(d + "T00:00:00");
  x.setDate(x.getDate() + n);
  return isoDate(x);
}

export default async function ProductionPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const user = await requirePermission("production.view");
  const sp = await searchParams;
  const day = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : isoDate();
  const start = dbDate(day);
  const batches = await prisma.productionBatch.findMany({
    where: { productionDate: start },
    include: { product: true, responsible: true },
    orderBy: [{ status: "asc" }, { batchCode: "asc" }],
  });
  const done = batches.filter((b) => b.status === "COMPLETED");
  const planned = batches.filter((b) => b.status !== "CANCELLED").reduce((s, b) => s + b.plannedQty, 0);
  const actual = done.reduce((s, b) => s + (b.actualQty ?? 0), 0);
  const waste = done.reduce((s, b) => s + b.wasteQty, 0);

  return (
    <>
      <PageHeader
        title="Production"
        subtitle={new Date(day + "T00:00:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
        actions={<>
          <Link href={`/production?date=${shift(day, -1)}`} className="btn-secondary">← Previous day</Link>
          <form className="flex gap-1"><input type="date" name="date" defaultValue={day} className="input w-40" aria-label="Choose date" /><button className="btn-secondary">Go</button></form>
          <Link href={`/production?date=${shift(day, 1)}`} className="btn-secondary">Next day →</Link>
          {day !== isoDate() && <Link href="/production" className="btn-secondary">Today</Link>}
          {can(user.role, "production.plan") && <Link href={`/production/plan?date=${day}`} className="btn-primary">+ Plan production</Link>}
        </>}
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-4">
        <Stat label="Batches" value={batches.length} hint={`${done.length} completed`} />
        <Stat label="Planned units" value={planned} />
        <Stat label="Actual produced" value={actual} hint={done.length ? `${Math.round((actual / Math.max(1, done.reduce((s, b) => s + b.plannedQty, 0))) * 100)}% of plan (completed batches)` : undefined} />
        <Stat label="Damaged / wasted" value={waste} tone={waste > 0 ? "warn" : undefined} />
      </div>
      <div className="card overflow-x-auto">
        {batches.length === 0 ? <Empty>No production planned for this day.</Empty> : (
          <table className="table">
            <thead><tr><th>Batch</th><th>Product</th><th className="text-right">Planned</th><th className="text-right">Actual</th><th className="text-right">Waste</th><th>Responsible</th><th>Status</th></tr></thead>
            <tbody>
              {batches.map((b) => (
                <tr key={b.id} className="hover:bg-stone-50">
                  <td><Link href={`/production/${b.id}`} className="link font-mono text-xs">{b.batchCode}</Link></td>
                  <td>{b.product.name}{b.notes && <div className="text-xs text-stone-500">{b.notes}</div>}</td>
                  <td className="text-right">{b.plannedQty}</td>
                  <td className="text-right">{b.actualQty ?? "—"}</td>
                  <td className="text-right">{b.status === "COMPLETED" ? b.wasteQty : "—"}</td>
                  <td>{b.responsible.fullName}</td>
                  <td><StatusBadge status={b.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
