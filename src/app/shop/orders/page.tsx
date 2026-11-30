import Link from "next/link";
import { ReceiptText } from "lucide-react";
import { prisma } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { money, dateTime } from "@/lib/format";
import { linkClass } from "@/lib/ui";
import { PageHeader } from "@/components/page-header";
import { Indicator, StatusBadge } from "@/components/status-badge";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default async function MyOrders() {
  const user = await requirePermission("shop.use");
  const orders = await prisma.customerOrder.findMany({ where: { customer: { userId: user.id } }, orderBy: { orderDate: "desc" } });
  return (
    <>
      <PageHeader title="My orders" actions={<Button asChild><Link href="/shop/order">New order</Link></Button>} />
      <Card className="gap-0 py-0">
        {orders.length === 0 ? (
          <EmptyState icon={ReceiptText} title="You haven't placed any orders yet"><Button asChild><Link href="/shop/order">Place an order</Link></Button></EmptyState>
        ) : (
          <Table>
            <TableHeader><TableRow><TableHead className="pl-4">Reference</TableHead><TableHead>Placed</TableHead><TableHead>Collection</TableHead><TableHead className="text-right">Total</TableHead><TableHead>Type</TableHead><TableHead className="pr-4">Status</TableHead></TableRow></TableHeader>
            <TableBody>
              {orders.map((o) => (
                <TableRow key={o.id}>
                  <TableCell className="pl-4"><Link href={`/shop/orders/${o.id}`} className={linkClass}>{o.reference}</Link></TableCell>
                  <TableCell>{dateTime(o.orderDate)}</TableCell>
                  <TableCell>{dateTime(o.collectionAt)}</TableCell>
                  <TableCell className="text-right tabular-nums">{money(o.totalCost)}</TableCell>
                  <TableCell>{o.isSpecial ? <Indicator tone="special">Special</Indicator> : <span className="text-muted-foreground">Standard</span>}</TableCell>
                  <TableCell className="pr-4"><StatusBadge status={o.status} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </>
  );
}
