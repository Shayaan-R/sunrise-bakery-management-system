import Link from "next/link";
import type { PaymentMethod, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { money, dateTime, label, isoDate } from "@/lib/format";
import { PageHeader, Empty, Stat } from "@/components/ui";

export default async function SalesHistory({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; method?: string }> }) {
  await requirePermission("sales.view");
  const sp = await searchParams;
  const from = sp.from ?? isoDate();
  const to = sp.to ?? isoDate();
  const where: Prisma.SaleWhereInput = {
    saleDate: { gte: new Date(from + "T00:00:00"), lte: new Date(to + "T23:59:59") },
    ...(sp.method ? { paymentMethod: sp.method as PaymentMethod } : {}),
  };
  const [sales, agg] = await Promise.all([
    prisma.sale.findMany({ where, include: { staff: true, _count: { select: { items: true } } }, orderBy: { saleDate: "desc" }, take: 300 }),
    prisma.sale.aggregate({ where, _sum: { total: true }, _count: true, _avg: { total: true } }),
  ]);
  return (
    <>
      <PageHeader title="Sales history" actions={<Link href="/sales" className="btn-primary">New sale</Link>} />
      <form className="card card-pad mb-4 grid gap-3 sm:grid-cols-[170px_170px_200px_auto]">
        <input type="date" name="from" defaultValue={from} className="input" aria-label="From" />
        <input type="date" name="to" defaultValue={to} className="input" aria-label="To" />
        <select name="method" defaultValue={sp.method ?? ""} className="input"><option value="">All payment methods</option>{["CASH", "CARD", "BANK_TRANSFER", "OTHER"].map((m) => <option key={m} value={m}>{label(m)}</option>)}</select>
        <button className="btn-secondary">Filter</button>
      </form>
      <div className="mb-4 grid gap-4 sm:grid-cols-3">
        <Stat label="Sales" value={agg._count} />
        <Stat label="Revenue" value={money(agg._sum.total)} />
        <Stat label="Average sale" value={money(agg._avg.total)} />
      </div>
      <div className="card overflow-x-auto">
        {sales.length === 0 ? <Empty>No sales in this period.</Empty> : (
          <table className="table">
            <thead><tr><th>Reference</th><th>Date & time</th><th>Staff</th><th className="text-right">Items</th><th>Payment</th><th className="text-right">Total</th></tr></thead>
            <tbody>
              {sales.map((s) => (
                <tr key={s.id}>
                  <td><Link href={`/sales/${s.id}`} className="link font-mono text-xs">{s.reference}</Link></td>
                  <td>{dateTime(s.saleDate)}</td>
                  <td>{s.staff.fullName}</td>
                  <td className="text-right">{s._count.items}</td>
                  <td>{label(s.paymentMethod)}</td>
                  <td className="text-right font-medium">{money(s.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
