import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { date, dbDate } from "@/lib/format";
import { PageHeader, Empty } from "@/components/ui";

export default async function DeliveriesPage({ searchParams }: { searchParams: Promise<{ supplier?: string; from?: string; to?: string }> }) {
  await requirePermission("deliveries.receive");
  const sp = await searchParams;
  const [deliveries, suppliers] = await Promise.all([
    prisma.ingredientDelivery.findMany({
      where: {
        ...(sp.supplier ? { supplierId: Number(sp.supplier) } : {}),
        deliveryDate: { ...(sp.from ? { gte: dbDate(sp.from) } : {}), ...(sp.to ? { lte: dbDate(sp.to) } : {}) },
      },
      include: { supplier: true, receivedBy: true, _count: { select: { batches: true } } },
      orderBy: [{ deliveryDate: "desc" }, { id: "desc" }],
      take: 100,
    }),
    prisma.supplier.findMany({ orderBy: { name: "asc" } }),
  ]);
  return (
    <>
      <PageHeader title="Ingredient deliveries" actions={<Link href="/deliveries/new" className="btn-primary">+ Receive delivery</Link>} />
      <form className="card card-pad mb-4 grid gap-3 sm:grid-cols-[1fr_170px_170px_auto]">
        <select name="supplier" defaultValue={sp.supplier ?? ""} className="input"><option value="">All suppliers</option>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        <input type="date" name="from" defaultValue={sp.from} className="input" aria-label="From date" />
        <input type="date" name="to" defaultValue={sp.to} className="input" aria-label="To date" />
        <button className="btn-secondary">Filter</button>
      </form>
      <div className="card overflow-x-auto">
        {deliveries.length === 0 ? <Empty>No deliveries found.</Empty> : (
          <table className="table">
            <thead><tr><th>Reference</th><th>Date</th><th>Supplier</th><th className="text-right">Batches</th><th>Received by</th><th>Notes</th></tr></thead>
            <tbody>
              {deliveries.map((d) => (
                <tr key={d.id}>
                  <td><Link href={`/deliveries/${d.id}`} className="link font-mono text-xs">{d.reference}</Link></td>
                  <td>{date(d.deliveryDate)}</td>
                  <td>{d.supplier.name}</td>
                  <td className="text-right">{d._count.batches}</td>
                  <td>{d.receivedBy.fullName}</td>
                  <td className="text-stone-500">{d.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
