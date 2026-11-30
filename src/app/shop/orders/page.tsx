import Link from "next/link";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { money, dateTime } from "@/lib/format";
import { PageHeader, StatusBadge, Empty, Badge } from "@/components/ui";

export default async function MyOrders() {
  const user = await requirePermission("shop.use");
  const orders = await prisma.customerOrder.findMany({ where: { customer: { userId: user.id } }, include: { _count: { select: { items: true } } }, orderBy: { orderDate: "desc" } });
  return (
    <>
      <PageHeader title="My orders" actions={<Link href="/shop/order" className="btn-primary">New order</Link>} />
      <div className="card overflow-x-auto">
        {orders.length === 0 ? <Empty>You have not placed any orders yet.</Empty> : (
          <table className="table">
            <thead><tr><th>Reference</th><th>Placed</th><th>Collection</th><th className="text-right">Total</th><th>Type</th><th>Status</th></tr></thead>
            <tbody>{orders.map((o) => <tr key={o.id}><td><Link href={`/shop/orders/${o.id}`} className="link font-mono text-xs">{o.reference}</Link></td><td>{dateTime(o.orderDate)}</td><td>{dateTime(o.collectionAt)}</td><td className="text-right">{money(o.totalCost)}</td><td>{o.isSpecial ? <Badge tone="violet">Special</Badge> : "Standard"}</td><td><StatusBadge status={o.status} /></td></tr>)}</tbody>
          </table>
        )}
      </div>
    </>
  );
}
