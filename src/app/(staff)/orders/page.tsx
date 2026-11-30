import Link from "next/link";
import type { Prisma, OrderStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { money, dateTime, label } from "@/lib/format";
import { PageHeader, StatusBadge, Badge, Empty, Tabs } from "@/components/ui";

const STATUSES: OrderStatus[] = ["RECEIVED", "CONFIRMED", "IN_PREPARATION", "READY_FOR_COLLECTION", "COLLECTED", "CANCELLED"];

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; from?: string; to?: string; special?: string }> }) {
  const user = await requirePermission("orders.view");
  const sp = await searchParams;
  const status = sp.status ?? "open";
  const where: Prisma.CustomerOrderWhereInput = {
    ...(status === "open" ? { status: { notIn: ["COLLECTED", "CANCELLED"] } } : status !== "all" ? { status: status as OrderStatus } : {}),
    ...(sp.q ? { OR: [{ reference: { contains: sp.q } }, { customer: { fullName: { contains: sp.q } } }, { customer: { phone: { contains: sp.q } } }] } : {}),
    ...(sp.special ? { isSpecial: true } : {}),
    ...(sp.from || sp.to ? { collectionAt: { ...(sp.from ? { gte: new Date(sp.from + "T00:00:00") } : {}), ...(sp.to ? { lte: new Date(sp.to + "T23:59:59") } : {}) } } : {}),
  };
  const [orders, counts] = await Promise.all([
    prisma.customerOrder.findMany({ where, include: { customer: true, _count: { select: { items: true } } }, orderBy: { collectionAt: status === "open" ? "asc" : "desc" }, take: 200 }),
    prisma.customerOrder.groupBy({ by: ["status"], _count: true }),
  ]);
  const count = (s: string) => counts.find((c) => c.status === s)?._count ?? 0;
  const openCount = counts.filter((c) => c.status !== "COLLECTED" && c.status !== "CANCELLED").reduce((s, c) => s + c._count, 0);
  const qs = (s: string) => `/orders?status=${s}${sp.q ? `&q=${encodeURIComponent(sp.q)}` : ""}`;

  return (
    <>
      <PageHeader title="Customer orders" subtitle="Track orders from received to collected" actions={can(user.role, "orders.create") && <Link href="/orders/new" className="btn-primary">+ New order</Link>} />
      <Tabs active={status} items={[{ key: "open", label: `Open (${openCount})`, href: qs("open") }, ...STATUSES.map((s) => ({ key: s, label: `${label(s)} (${count(s)})`, href: qs(s) })), { key: "all", label: "All", href: qs("all") }]} />
      <form className="card card-pad mb-4 grid gap-3 sm:grid-cols-[1fr_160px_160px_auto_auto]">
        <input type="hidden" name="status" value={status} />
        <input name="q" defaultValue={sp.q} placeholder="Search reference, customer name or phone…" className="input" />
        <input type="date" name="from" defaultValue={sp.from} className="input" aria-label="Collection from" />
        <input type="date" name="to" defaultValue={sp.to} className="input" aria-label="Collection to" />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="special" value="1" defaultChecked={!!sp.special} /> Special only</label>
        <button className="btn-secondary">Filter</button>
      </form>
      <div className="card overflow-x-auto">
        {orders.length === 0 ? <Empty>No orders found.</Empty> : (
          <table className="table">
            <thead><tr><th>Reference</th><th>Customer</th><th>Collection</th><th className="text-right">Items</th><th className="text-right">Total</th><th>Type</th><th>Status</th></tr></thead>
            <tbody>
              {orders.map((o) => {
                const overdue = o.collectionAt < new Date() && !["COLLECTED", "CANCELLED"].includes(o.status);
                return (
                  <tr key={o.id} className="hover:bg-stone-50">
                    <td><Link href={`/orders/${o.id}`} className="link font-mono text-xs">{o.reference}</Link></td>
                    <td>{o.customer.fullName}<div className="text-xs text-stone-500">{o.customer.phone}</div></td>
                    <td className={overdue ? "font-medium text-red-600" : ""}>{dateTime(o.collectionAt)}{overdue && <div className="text-xs">Overdue</div>}</td>
                    <td className="text-right">{o._count.items}</td>
                    <td className="text-right font-medium">{money(o.totalCost)}</td>
                    <td>{o.isSpecial ? <Badge tone="violet">Special</Badge> : <Badge>Standard</Badge>}</td>
                    <td><StatusBadge status={o.status} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
